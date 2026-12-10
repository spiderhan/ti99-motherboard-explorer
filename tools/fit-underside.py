#!/usr/bin/env python3
"""
Fit the underside photo to the board drawing, and write board-bottom.jpg.

Run from the project folder:
    node tests/dump.js                  # writes tests/.legs.json: where the page draws every leg (SVG units, top view)
    python3 tools/fit-underside.py      # needs python3 with opencv-python, numpy, scipy

What it does (in plain words)
  1. Finds the bright round solder pads in the photo (blob finder).
  2. Starts from the four corner pads of the TMS9900, which were read by eye (SEED_PHOTO below), and builds a first guess of how photo pixels
     map to the drawing. The photo is the TOP VIEW FLIPPED TOP-TO-BOTTOM (the board was turned over like a page), so the guess flips y.
  3. "Grows" the match outwards: at each step it pairs every drawn leg within a growing radius with the nearest pad (never further than
     MATCH_TOL units away), refits, and widens the radius. Growing outwards in small steps is what stops it locking onto the wrong pad
     (pads are 6.4 units apart along a row, so a guess that is one pad out looks almost right).
  4. CONTROL pads = the four corner pads (first and last of each row) of every chip, where a pad was found. A plain least-squares homography
     (all control points, no 4-point shortcut, no lens model) is fitted from photo pixels to SVG units.
  5. HELD-OUT pads = every other leg that has a pad within MATCH_TOL units. They play no part in the final fit. The distance from where the
     drawing puts the leg to where the pad is in the warped photo is the honest error. A second test fits without one chip's corner pads
     and measures that chip (leave-one-chip-out).
  6. Writes board-bottom.jpg (2000 x 820, 2 pixels per unit, in TOP-VIEW coordinates: a pad sits at the same SVG position as its leg; the
     page flips the whole drawing under y -> 410 - y to show the underside), tools/board-bottom-homography.json and /tmp/shots/under_fit*.png
     (control = green, held-out = yellow, red line from where the drawing says the pad is to where it is).

Limits worth knowing: a "pad found" means a bright blob within MATCH_TOL (3 units) of the leg, so a leg that is really further out than that
is counted as "not found" rather than as a big error; the report prints how many were found. Pad centres from the blob finder are good to
about half a unit. The drawn legs themselves come from the chip outlines in the top photo and are only good to a unit or two.

If the owner sends a sharper photo: save it as photos/underside-2.png (or any path, passed as the first argument), look at the photo and
update SEED_PHOTO (photo pixel of CPU pins 1, 32, 33, 64 - the two long rows of 32 pads in the middle), rerun, then rerun the tests.
"""
import cv2, numpy as np, json, sys, os
from scipy.spatial import cKDTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PHOTO = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'photos', 'underside-1.png')
LEGS = json.load(open(os.path.join(ROOT, 'tests', '.legs.json')))
OUT_JPG = os.path.join(ROOT, 'board-bottom.jpg')
OUT_JSON = os.path.join(ROOT, 'tools', 'board-bottom-homography.json')
SHOTS = '/tmp/shots'
os.makedirs(SHOTS, exist_ok=True)
VB_W, VB_H, PX = 1000, 410, 2                     # drawing size in units, and output pixels per unit
# Photo pixel of the four corner pads of the TMS9900 (read by eye from photos/underside-1.png, good to a pixel or two):
# pin 1 (upper row, left end), pin 32 (upper row, right end), pin 33 (lower row, right end), pin 64 (lower row, left end).
SEED_PHOTO = {1: (1072, 555), 32: (1510, 550), 33: (1510, 677), 64: (1076, 680)}
PX_PER_UNIT = 2.19                                # rough photo pixels per SVG unit (from the CPU row: 31 pitches = 438 px)
MATCH_TOL = 3.0                                   # units: a pad counts as found for a leg if it is this close (pitch is 6.4, so < half a pitch)
GROW_START, GROW_STEP = 50, 40                    # units: radius round the CPU where matching starts, and how much it widens each step

def proj(H, p):
    q = np.c_[p, np.ones(len(p))] @ H.T
    return q[:, :2] / q[:, 2:3]

im = cv2.imread(PHOTO)
if im is None: sys.exit('cannot read ' + PHOTO)
gray = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32)
svg = np.array([[l['x'], l['y']] for l in LEGS])
ident = lambda i: '%s%s pin %d' % (LEGS[i]['id'], '' if LEGS[i]['rect'] == 0 else '/%d' % LEGS[i]['rect'], LEGS[i]['pin'])

# ---- 1. find the pads (difference of two blurs, local maxima, centre by weighted average) ---------------------------------------
dog = cv2.GaussianBlur(gray, (0, 0), 4.0) - cv2.GaussianBlur(gray, (0, 0), 9.0)
mx = cv2.dilate(dog, np.ones((9, 9)))
ys, xs = np.nonzero((dog == mx) & (dog > 8))
blobs = []
yy, xx = np.mgrid[-5:6, -5:6]
for x, y in zip(xs, ys):
    if x < 8 or y < 8 or x > gray.shape[1] - 9 or y > gray.shape[0] - 9: continue
    w = np.clip(dog[y - 5:y + 6, x - 5:x + 6], 0, None); t = w.sum()
    blobs.append((x + (w * xx).sum() / t, y + (w * yy).sum() / t))
# (A second finder for the dark rings of pads under the foil was tried and dropped: its matches were no better than chance, median 2.1 units
#  against 0.95 for bright pads, so they would only have flattered the numbers. Pads under the foil are checked by eye instead.)
NBRIGHT = len(blobs)
blobs = np.array(blobs); tree_b = cKDTree(blobs)
print('bright pad blobs found in the photo:', NBRIGHT)

# ---- 2/3. seed, then grow ---------------------------------------------------------------------------------------------------------
cpu = {l['pin']: i for i, l in enumerate(LEGS) if l['id'] == 'cpu'}
seedS = np.array([svg[cpu[p]] for p in SEED_PHOTO], np.float32)
seedP = [SEED_PHOTO[p] for p in SEED_PHOTO]          # used as read by eye (good to a pixel or two); the growing step below refines everything
H_svg2photo = cv2.getPerspectiveTransform(seedS, np.array(seedP, np.float32)).astype(float)
centre = svg[[cpu[p] for p in SEED_PHOTO]].mean(0)

def associate(Hm, subset):
    """pair each leg in `subset` (indices) with its nearest bright pad within MATCH_TOL units (each used once).
    Returns {leg: index into blobs}"""
    tol = MATCH_TOL * PX_PER_UNIT
    pp = proj(Hm, svg[subset]); pairs, used = {}, set()
    d, k = tree_b.query(pp)
    for j in np.argsort(d):
        if d[j] < tol and k[j] not in used: used.add(k[j]); pairs[subset[j]] = int(k[j])
    return pairs
def fit_h(idx_pairs):                              # least-squares homography photo -> svg over every pair given
    legs = list(idx_pairs); P = blobs[[idx_pairs[l] for l in legs]]; S = svg[legs]
    H, _ = cv2.findHomography(P.astype(np.float32), S.astype(np.float32), 0)
    return H
rho = GROW_START
while True:
    subset = np.nonzero(np.hypot(*(svg - centre).T) < rho)[0]
    for _ in range(4):
        pairs = associate(H_svg2photo, subset)
        Hi = fit_h(pairs); H_svg2photo = np.linalg.inv(Hi)
    if len(subset) == len(svg): break
    rho += GROW_STEP
all_pairs = associate(H_svg2photo, np.arange(len(svg)))
print('legs with a bright pad within %.1f units after growing: %d of %d' % (MATCH_TOL, len(all_pairs), len(svg)))

# ---- 4. control set and final fit --------------------------------------------------------------------------------------------------
ends = set()
for i, l in enumerate(LEGS):
    n = sum(1 for m in LEGS if m['id'] == l['id'] and m['rect'] == l['rect']) // 2
    if l['pin'] in (1, n, n + 1, 2 * n): ends.add(i)
control = {i: b for i, b in all_pairs.items() if i in ends}
H = fit_h(control)                                  # photo px -> SVG units
for _ in range(2):                                  # drop a corner pad only if it is well out of line with the rest (wrongly paired)
    e0 = {i: np.hypot(*(proj(H, blobs[[b]])[0] - svg[i])) for i, b in control.items()}
    bad = [i for i, v in e0.items() if v > 3.0]
    if not bad: break
    control = {i: b for i, b in control.items() if i not in bad}; H = fit_h(control)
dropped = sorted(set(ends) - set(control))
held = {i: b for i, b in all_pairs.items() if i not in ends}
pad_svg = lambda b: proj(H, blobs[[b]])[0]
err = lambda i, b: float(np.hypot(*(pad_svg(b) - svg[i])))
e_ctrl = np.array([err(i, b) for i, b in control.items()])
e_held = np.array([err(i, b) for i, b in held.items()])
# a held-out pad found by the grown match might sit more than MATCH_TOL out under the final fit; that is kept and counted, not hidden
def stats(a): a = np.asarray(a); return dict(n=int(len(a)), median=round(float(np.median(a)), 2), mean=round(float(a.mean()), 2),
                                            p90=round(float(np.percentile(a, 90)), 2), worst=round(float(a.max()), 2))
rep = dict(legs_total=len(svg), control=stats(e_ctrl), held_out=stats(e_held),
           held_out_legs_with_no_pad_found=int(len(svg) - len(all_pairs)), held_out_within_2_units_percent=round(float((e_held <= 2).mean() * 100), 1))
print('control pads (corner pads of every chip):', len(control), ' dropped:', [ident(i) for i in dropped])
print('control error (units):', rep['control'])
print('held-out error (units):', rep['held_out'], '; within 2 units: %.1f%%' % rep['held_out_within_2_units_percent'])

# leave-one-chip-out: refit without one chip's corner pads, then measure every pad found on that chip
chips = sorted(set((l['id'], l['rect']) for l in LEGS))
loco = {}
for (cid, rc) in chips:
    mine = [i for i, l in enumerate(LEGS) if l['id'] == cid and l['rect'] == rc]
    rest = {i: b for i, b in control.items() if i not in mine}
    mine_found = [i for i in mine if i in all_pairs]
    if len(rest) < 20 or not mine_found: continue
    Hx = fit_h(rest)
    loco[(cid, rc)] = [float(np.hypot(*(proj(Hx, blobs[[all_pairs[i]]])[0] - svg[i]))) for i in mine_found]
allv = np.concatenate(list(loco.values()))
rep['leave_one_chip_out'] = stats(allv)
print('leave-one-chip-out error (units):', rep['leave_one_chip_out'])

# per chip and per region
perchip = {}
for (cid, rc) in chips:
    idx = [i for i, l in enumerate(LEGS) if l['id'] == cid and l['rect'] == rc and i in all_pairs]
    if not idx: continue
    d = np.array([pad_svg(all_pairs[i]) - svg[i] for i in idx]); e = np.hypot(*d.T)
    perchip['%s%s' % (cid, '' if rc == 0 else '/%d' % rc)] = dict(found=len(idx), of=int(sum(1 for l in LEGS if l['id'] == cid and l['rect'] == rc)),
        median=round(float(np.median(e)), 2), worst=round(float(e.max()), 2), pads_minus_legs_dx=round(float(np.median(d[:, 0])), 2), pads_minus_legs_dy=round(float(np.median(d[:, 1])), 2))
rep['per_chip'] = perchip
reg = {}
for i, b in all_pairs.items():
    c = min(3, int(svg[i][0] // 250)); r = 'upper' if svg[i][1] < 205 else 'lower'
    reg.setdefault('x%03d-%04d %s' % (c * 250, c * 250 + 250, r), []).append(err(i, b))
rep['per_region'] = {k: dict(n=len(v), median=round(float(np.median(v)), 2), p90=round(float(np.percentile(v, 90)), 2), worst=round(float(max(v)), 2)) for k, v in sorted(reg.items())}
for k, v in rep['per_region'].items(): print('region', k, v)
worst_chips = sorted(perchip.items(), key=lambda kv: -abs(kv[1]['median']))[:8]
print('chips whose pads sit furthest from their drawn legs:'); [print('  ', k, v) for k, v in worst_chips]

# ---- 6. outputs ---------------------------------------------------------------------------------------------------------------------
M = np.diag([PX, PX, 1.0]) @ H                                              # photo px -> output px
warp = cv2.warpPerspective(im, M, (VB_W * PX, VB_H * PX), flags=cv2.INTER_AREA)
cv2.imwrite(OUT_JPG, warp, [cv2.IMWRITE_JPEG_QUALITY, 82])
Hs = H / H[2, 2]
json.dump(dict(
    description="3x3 homography: underside photo pixels (x,y) -> SVG units (viewBox 0 0 1000 410) in TOP-VIEW coordinates, i.e. already mirrored "
                "(the photo is the top view flipped top-to-bottom: the board was turned over like a page, so the edge connector stays on the right) "
                "so that every solder pad lands on the SVG position of its leg. Photo photos/underside-1.png, 2307x1301. Least squares over the control "
                "pads (the four corner pads of every chip), no lens model (a cubic correction was tried and gained almost nothing). board-bottom.jpg is "
                "the photo warped with this at 2 pixels per unit. The page draws it under a vertical flip, y -> 410 - y, to show the board as seen from "
                "below. Made by tools/fit-underside.py.",
    H=Hs.tolist(), mirror="vertical: y -> 410 - y when drawn as seen from below", pixels_per_svg_unit_output=PX,
    source_photo=os.path.basename(PHOTO), control_points=len(control),
    control_pads=[ident(i) for i in sorted(control)], dropped_corner_pads=[ident(i) for i in dropped],
    fit_error_units=rep), open(OUT_JSON, 'w'), indent=1)

F = 2                                                                       # diagnostic picture is drawn at twice the board-bottom.jpg size
ov = cv2.resize(warp, None, fx=F, fy=F, interpolation=cv2.INTER_CUBIC)
for i, b in all_pairs.items():
    pad = pad_svg(b) * PX * F; dr = svg[i] * PX * F
    col = (0, 255, 0) if i in control else (0, 255, 255)
    cv2.line(ov, tuple(np.round(dr).astype(int)), tuple(np.round(pad).astype(int)), (0, 0, 255), 1)
    cv2.circle(ov, tuple(np.round(pad).astype(int)), 5, col, 1)
for i in range(len(svg)):
    if i not in all_pairs: cv2.circle(ov, tuple(np.round(svg[i] * PX * F).astype(int)), 3, (255, 0, 255), 1)   # magenta: no pad found near this leg
cv2.imwrite(os.path.join(SHOTS, 'under_fit.png'), ov)
cv2.imwrite(os.path.join(SHOTS, 'under_fit_cpu.png'), ov[int(120 * PX * F):int(260 * PX * F), int(440 * PX * F):int(760 * PX * F)])
print('wrote', OUT_JPG, OUT_JSON)
