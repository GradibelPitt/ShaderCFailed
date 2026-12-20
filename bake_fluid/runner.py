# Waits for bake jobs: each bake_fluid/jobs/<name>.txt holds the bake_stream.py arguments on one line; it is run in a background
# Blender and renamed to .done. Stops by itself after 3 hours with nothing to do, or when bake_fluid/jobs/stop exists.
import subprocess, os, time, bpy
here = os.path.dirname(os.path.abspath(__file__)); jobs = os.path.join(here, 'jobs'); os.makedirs(jobs, exist_ok=True)
log = open(os.path.join(here, 'run.log'), 'a'); idle = time.time()
print(time.ctime(), 'runner up', file=log, flush=True)
while time.time() - idle < 3 * 3600 and not os.path.exists(os.path.join(jobs, 'stop')):
    todo = sorted(f for f in os.listdir(jobs) if f.endswith('.txt'))
    if not todo: time.sleep(10); continue
    f = os.path.join(jobs, todo[0]); args = open(f).read().split(); os.replace(f, f[:-4] + '.running')
    cmd = [bpy.app.binary_path, '-b', '--factory-startup', '--python', os.path.join(here, 'bake_stream.py'), '--', here] + args
    print(time.ctime(), ' '.join(cmd), file=log, flush=True)
    r = subprocess.run(cmd, stdout=log, stderr=log)
    print(time.ctime(), 'exit', r.returncode, file=log, flush=True)
    os.replace(f[:-4] + '.running', f[:-4] + '.done'); idle = time.time()
print(time.ctime(), 'runner stopped', file=log, flush=True)
