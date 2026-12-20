# Turns a liquid mesh (a falling stream) into a fixed grid: for each ring down the stream, its centre and its radius all round.
import numpy as np
def sample(V, T, L, NR, NS):
    R = np.zeros((NR, NS), np.float32); C = np.zeros((NR, 2), np.float32); has = np.zeros(NR, bool)
    if len(T) == 0: return R, C, has
    E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); E.sort(axis=1); E = np.unique(E, axis=0)
    a, b = V[E[:, 0]], V[E[:, 1]]; za, zb = a[:, 2], b[:, 2]
    keep = za != zb; a, b, za, zb = a[keep], b[keep], za[keep], zb[keep]
    dz = L / (NR - 1); lo, hi = np.minimum(za, zb), np.maximum(za, zb)
    i0 = np.ceil(-hi / dz).astype(np.int64); i1 = np.floor(-lo / dz).astype(np.int64)
    P = []; I = []
    for k in range(6):
        i = i0 + k; m = (i <= i1) & (i >= 0) & (i < NR)
        if not m.any(): continue
        zi = -i[m] * dz; t = (zi - za[m]) / (zb[m] - za[m])
        P.append(a[m][:, :2] + t[:, None] * (b[m][:, :2] - a[m][:, :2])); I.append(i[m])
    if not P: return R, C, has
    P = np.concatenate(P); I = np.concatenate(I)
    cnt = np.bincount(I, minlength=NR); has = cnt > 0
    C[:, 0] = np.bincount(I, P[:, 0], NR) / np.maximum(cnt, 1); C[:, 1] = np.bincount(I, P[:, 1], NR) / np.maximum(cnt, 1)
    d = P - C[I]; r = np.hypot(d[:, 0], d[:, 1]); ang = np.arctan2(d[:, 1], d[:, 0])
    bn = (np.floor((ang + np.pi) / (2 * np.pi) * NS).astype(np.int64)) % NS
    flat = np.zeros(NR * NS, np.float32) - 1; np.maximum.at(flat, I * NS + bn, r); flat = flat.reshape(NR, NS)
    xs = np.arange(NS)
    for i in np.nonzero(has)[0]:
        row = flat[i]; ok = row >= 0
        if ok.all(): R[i] = row; continue
        k = xs[ok]; R[i] = np.interp(xs, k, row[ok], period=NS)
    # rings with no water: centre carried over from the nearest rings that have some
    if has.any() and not has.all():
        idx = np.nonzero(has)[0]
        for c in range(2): C[:, c] = np.interp(np.arange(NR), idx, C[idx, c])
    return R, C, has

def loop(Rs, Cs, a, Lf, K):
    """frames a..a+Lf-1 as a seamless loop; the last K frames fade into the K frames before a"""
    R = Rs[a:a + Lf].copy(); C = Cs[a:a + Lf].copy()
    for j in range(K):
        i = Lf - K + j; w = (j + 1) / (K + 1); w = w * w * (3 - 2 * w)
        R[i] = (1 - w) * Rs[a + i] + w * Rs[a + i - Lf]; C[i] = (1 - w) * Cs[a + i] + w * Cs[a + i - Lf]
    return R, C

def write(path, R, C, meta):
    import json
    rmax = float(R.max()) or 1.0; cmax = float(np.abs(C).max()) or 1e-3
    np.clip(np.round(R / rmax * 255), 0, 255).astype(np.uint8).tofile(path + '_r.bin')
    np.clip(np.round(C / cmax * 127.5 + 127.5), 0, 255).astype(np.uint8).tofile(path + '_c.bin')
    meta = dict(meta, rmax=rmax, cmax=cmax, nf=int(R.shape[0]), nr=int(R.shape[1]), ns=int(R.shape[2]))
    open(path + '.json', 'w').write(json.dumps(meta))
    return meta
