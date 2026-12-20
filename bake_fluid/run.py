# Runs both stream bakes, one after the other, each in its own background Blender. Log: bake_fluid/run.log
import subprocess, os, sys, time, bpy
here = os.path.dirname(os.path.abspath(__file__))
log = open(os.path.join(here, 'run.log'), 'a')
def go(*a):
    cmd = [bpy.app.binary_path, '-b', '--factory-startup', '--python', os.path.join(here, 'bake_stream.py'), '--', here] + [str(x) for x in a]
    print(time.ctime(), ' '.join(cmd), file=log, flush=True)
    r = subprocess.run(cmd, stdout=log, stderr=log)
    print(time.ctime(), 'exit', r.returncode, file=log, flush=True)
#   name        W    L    res  v0   inR    shape secs NR  NS
go('pour_big',  1.5, 6.4, 280, 1.6, 0.18,  'box', 8,  256, 48)
go('pour_leak', 0.4, 6.4, 800, 1.0, 0.035, 'cyl', 8,  256, 16)
print(time.ctime(), 'all done', file=log, flush=True)
