"""The long render, unattended. Finished frames are kept, so it can stop at any time and start again.
  python render.py trial      one real frame of every shot at final settings; writes the honest time to intentos/estimate.json
  python render.py run        everything. Refuses unless all nine gates pass. There is no switch to skip that
  python render.py status
intentos/render.json:
 {"size":[1920,1080], "jobs":[{"name":"shot 1","dir":"final/main","start":0,"end":58,
   "command":["C:/.../blender.exe","-b","scene.blend","--python","SKILL/scripts/bl_render.py","--","--dir","{dir}","--frames","{frames}"]}]}
Optional: heat_pause 84, heat_resume 74, load_low 20, idle_minutes 10, stall_minutes 90, tries 4, poll 5, device "gpu"|"cpu", need_charger true.
It keeps the computer awake, waits while the charger is out, and pauses the render while the card is too hot, also in the middle of a frame.
General version of the queue that rendered our canyon film."""
import ctypes
import os
import shlex
import signal
import subprocess
import sys
import time
from common import Report, here, load, picture, refuse, run, save, size_of, state

WIN = os.name == "nt"
BASE = {"heat_pause": 84, "heat_resume": 74, "load_low": 20, "idle_minutes": 10, "stall_minutes": 90, "tries": 4, "poll": 5, "device": "gpu", "need_charger": True}


class Queue:
    def __init__(self):
        self.c = {**BASE, **load(state("render.json"), "The render plan")}
        self.jobs = self.c.get("jobs", [])
        if not self.jobs:
            refuse("render.json lists no jobs")
        self.good, self.busy, self.rendered, self.quiet, self.paused = {}, 0.0, 0, False, 0.0
        self.total = sum(j["end"] - j["start"] for j in self.jobs)
        self.guard = self.one_at_a_time()

    # ---------- files
    def frame(self, job, f):
        return os.path.join(here(job["dir"]), f"{f:04d}.png")

    def done(self, job, f):
        """A frame counts when it opens fully and has the right size, not when a file merely exists."""
        p = self.frame(job, f)
        try:
            key = (p, os.path.getmtime(p), os.path.getsize(p))
        except OSError:
            return False
        if key not in self.good:
            try:
                picture(p)
                self.good[key] = size_of(p) == tuple(self.c["size"])
            except Exception:
                return False                    # may still be being written: asked again next time
        return self.good[key]

    def missing(self, job):
        return [f for f in range(job["start"], job["end"]) if not self.done(job, f)]

    def log(self, text):
        print(text, flush=True)
        with open(state("render.log"), "a", encoding="utf-8") as f:
            f.write(time.strftime("%d %b %H:%M:%S ") + text + "\n")

    def status(self, text):
        left = sum(len(self.missing(j)) for j in self.jobs)
        n = self.total - left
        eta = f"about {left * self.busy / self.rendered / 3600:.1f} hours left\n" if self.rendered > 2 and left else ""
        with open(state("STATUS.txt.tmp"), "w", encoding="utf-8") as f:
            f.write(f"{time.strftime('%d %b %H:%M')}\n{n} of {self.total} frames done ({100 * n // self.total} percent)\n{text}\n{eta}")
        try:
            os.replace(state("STATUS.txt.tmp"), state("STATUS.txt"))
        except PermissionError:
            pass                                # someone has it open

    # ---------- the computer
    def one_at_a_time(self):
        os.makedirs(state(), exist_ok=True)
        f = open(state("render.lock"), "a+")
        try:
            if WIN:
                import msvcrt
                f.seek(0)
                msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            refuse("a render of this project is already running")
        return f                                # the system frees it if this program dies

    def card(self):
        """(load percent, degrees, memory used MB, memory total MB), or None when it cannot be read."""
        cmd = os.environ.get("INTENTOS_SENSOR")
        cmd = shlex.split(cmd) if cmd else ["nvidia-smi", "--query-gpu=utilization.gpu,temperature.gpu,memory.used,memory.total", "--format=csv,noheader,nounits"]
        try:
            out = subprocess.run(cmd, capture_output=True, text=True, timeout=20, creationflags=0x08000000 if WIN else 0).stdout
            return tuple(float(v) for v in out.strip().split("\n")[0].split(","))
        except Exception:
            return None

    def charger(self):
        if not self.c["need_charger"]:
            return True
        if WIN:
            class Power(ctypes.Structure):
                _fields_ = [("ac", ctypes.c_ubyte), ("flag", ctypes.c_ubyte), ("pct", ctypes.c_ubyte), ("r", ctypes.c_ubyte), ("a", ctypes.c_ulong), ("b", ctypes.c_ulong)]
            p = Power()
            ctypes.windll.kernel32.GetSystemPowerStatus(ctypes.byref(p))
            return p.ac != 0
        import glob
        states = [open(p).read().strip() for p in glob.glob("/sys/class/power_supply/A*/online")]
        return not states or "1" in states

    def awake(self, on):
        if WIN:
            ctypes.windll.kernel32.SetThreadExecutionState(0x80000001 if on else 0x80000000)

    def hold(self, p, on):
        if not WIN:
            os.kill(p.pid, signal.SIGSTOP if on else signal.SIGCONT)
            return
        nt = ctypes.windll.ntdll
        (nt.NtSuspendProcess if on else nt.NtResumeProcess)(ctypes.c_void_p(int(p._handle)))

    # ---------- one run of the renderer
    def go(self, job, frames):
        """Render these frames. Returns '' or the reason it was stopped."""
        for _ in iter(self.charger, True):
            self.awake(False), self.status("PAUSED: the charger is not plugged in"), time.sleep(self.c["poll"])
        self.awake(True)
        os.makedirs(here(job["dir"]), exist_ok=True)
        cmd = [x.replace("{dir}", here(job["dir"])).replace("{frames}", ",".join(map(str, frames))) for x in job["command"]]
        before, n0 = time.time(), len(frames)
        last, seen, busiest, warned, held = before, 0, before, False, None
        self.log(f"{job['name']}: {n0} frame(s) to do")
        # above normal priority: below normal, Windows gave the card to other programs and it sat at 0 to 4 percent
        with open(state(f"log_{job['name'].replace(' ', '_')}.txt"), "a") as out:
            p = subprocess.Popen(cmd, stdout=out, stderr=subprocess.STDOUT, cwd=here("."), creationflags=0x08008000 if WIN else 0)
            why = ""
            while p.poll() is None and not why:
                time.sleep(self.c["poll"])
                now, card = time.time(), self.card()
                n = sum(self.done(job, f) for f in frames)
                if n > seen:
                    self.rendered += n - seen
                    seen, last = n, now
                self.status("rendering " + job["name"] + (" (paused, too hot)" if held else ""))
                if card and card[1] >= self.c["heat_pause"] and not held:
                    self.hold(p, True)
                    held = now
                    self.log(f"card at {card[1]:.0f} degrees during a frame: paused")
                elif held and (not card or card[1] <= self.c["heat_resume"]):
                    self.hold(p, False)
                    self.paused += now - held
                    last, busiest, held = last + now - held, now, None
                    self.log("cool again: goes on")
                if held:
                    continue
                if self.c["device"] == "gpu" and card:
                    if card[0] >= self.c["load_low"]:
                        busiest = now
                    if now - before > 60 and now - busiest > 60 and not warned:
                        warned = True
                        self.log(f"WARNING: the card has done almost nothing for a minute ({card[0]:.0f} percent). Fine while the scene loads, not after")
                    if now - busiest > self.c["idle_minutes"] * 60:
                        why = "the card is idle: check that the scene uses the graphics card and that nothing else holds it"
                    if card[2] > .985 * card[3] and not self.quiet:
                        self.quiet = True
                        self.log(f"WARNING: card memory is full ({card[2]:.0f} of {card[3]:.0f} MB): frames may slow down badly")
                if now - last > self.c["stall_minutes"] * 60:
                    why = f"no frame for {self.c['stall_minutes']} minutes"
                if not self.charger():
                    why = "charger"
            if p.poll() is None:
                p.kill()
                p.wait()
        n = sum(self.done(job, f) for f in frames)
        self.rendered += n - seen
        self.busy += time.time() - before
        self.log(f"{job['name']}: {n} of {n0} done, code {p.returncode}" + (f", stopped: {why}" if why else ""))
        return why

    def trial(self):
        r, rows = Report("trial"), []
        for j in self.jobs:
            f = (j["start"] + j["end"] - 1) // 2
            if self.done(j, f):
                old = [x for x in (load(state("estimate.json"), "") if os.path.exists(state("estimate.json")) else {}).get("shots", []) if x["name"] == j["name"]]
                if old:
                    rows += old
                    continue
                refuse(f"{j['name']}: frame {f} exists but was never timed. Point 'dir' at a new folder")
            t, hot = time.time(), self.paused
            why = self.go(j, [f])
            if why or not self.done(j, f):
                r.fail(f"{j['name']}: frame {f} did not render" + (f" ({why})" if why else f". See intentos/log_{j['name'].replace(' ', '_')}.txt"))
                continue
            took = time.time() - t
            rows.append({"name": j["name"], "frame": f, "seconds": round(took, 1), "frames": j["end"] - j["start"]})
        if not r.faults:
            hours = sum(x["seconds"] * x["frames"] for x in rows) / 3600
            save(state("estimate.json"), {"hours_at_most": round(hours, 2), "shots": rows, "note": "each time includes loading the scene once, so the real total should be lower"})
            r.note(f"at most {hours:.1f} hours for {self.total} frames: " + ", ".join(f"{x['name']} {x['seconds']:.0f} s a frame" for x in rows))
            r.note("open every trial frame at full size before asking the user")
        return r.show()

    def everything(self):
        self.resume_file()
        for j in self.jobs:
            tries = 0
            while (need := self.missing(j)) and tries < self.c["tries"]:
                why = self.go(j, need)
                if why.startswith("the card is idle"):
                    self.status("STOPPED: " + why)
                    self.log("STOPPED: " + why)
                    return 1
                tries = tries if why == "charger" or len(self.missing(j)) < len(need) else tries + 1
        left = {j["name"]: self.missing(j) for j in self.jobs if self.missing(j)}
        self.awake(False)
        self.status("ALL FRAMES DONE" if not left else f"STOPPED: some frames keep failing: {left}")
        self.log("finished" if not left else f"FAILED: {left}")
        if not left:
            with open(state("DONE.txt"), "w") as f:
                f.write(f"{self.total} of {self.total}")
        return 1 if left else 0

    def resume_file(self):
        """A file to double-click after a restart, so the render does not depend on the chat app."""
        me, root = os.path.abspath(__file__), here(".")
        if WIN:
            text = f'@echo off\nrem Safe to run twice: the second copy closes itself.\nset "INTENTOS_PROJECT={root}"\ncd /d "{root}"\n"{sys.executable}" "{me}" run\npause\n'
        else:
            text = f'#!/bin/sh\ncd "{root}" && INTENTOS_PROJECT="{root}" "{sys.executable}" "{me}" run\n'
        with open(state("RESUME_RENDER" + (".bat" if WIN else ".sh")), "w") as f:
            f.write(text)


def main(a):
    if a == ["status"]:
        p = state("STATUS.txt")
        print(open(p, encoding="utf-8").read() if os.path.exists(p) else "nothing has been rendered yet")
        return 0
    if a == ["trial"]:
        return Queue().trial()
    if a == ["run"]:
        import gate
        if not gate.passed(9):
            print("RENDER REFUSED")
            return 1
        return Queue().everything()
    refuse(__doc__)


if __name__ == "__main__":
    run(main)
