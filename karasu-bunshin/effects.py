from __future__ import annotations

import math
import time
from dataclasses import dataclass
from enum import Enum
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np


class EffectState(str, Enum):
    LIVE = "LIVE"
    VANISHING = "VANISHING"
    VANISHED = "VANISHED"
    REAPPEARING = "REAPPEARING"


@dataclass
class CrowParticle:
    x: float
    y: float
    vx: float
    vy: float
    ax: float
    ay: float
    z: float
    vz: float
    base_scale: float
    angle: float
    spin: float
    flap_phase: float
    flap_speed: float
    sway_amp: float
    sway_freq: float
    sway_phase: float
    delay: float
    lifetime: float
    sharingan: bool
    opacity: float = 1.0
    target_x: float = 0.0
    target_y: float = 0.0
    start_x: float = 0.0
    start_y: float = 0.0
    mode: str = "outward"  # "outward" or "inward"


@dataclass
class FeatherParticle:
    x: float
    y: float
    vx: float
    vy: float
    angle: float
    spin: float
    scale: float
    sway_amp: float
    sway_freq: float
    sway_phase: float
    variant: int
    delay: float
    lifetime: float
    opacity: float = 0.95


@dataclass
class SmokeParticle:
    x: float
    y: float
    vx: float
    vy: float
    start_scale: float
    end_scale: float
    angle: float
    spin: float
    variant: int
    delay: float
    lifetime: float
    max_opacity: float


def _smoothstep(edge0: float, edge1: float, x: float | np.ndarray) -> float | np.ndarray:
    t = np.clip((x - edge0) / max(1e-6, edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def _generate_value_noise(h: int, w: int, seed: int = 42) -> np.ndarray:
    """Create a smooth multi-octave float32 noise field in [0, 1]."""
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    weights = [(16, 10, 0.45), (32, 20, 0.30), (64, 40, 0.17), (128, 72, 0.08)]
    for gw, gh, weight in weights:
        grid = rng.random((gh, gw), dtype=np.float32)
        up = cv2.resize(grid, (w, h), interpolation=cv2.INTER_CUBIC)
        acc += up * weight
    mn, mx = float(acc.min()), float(acc.max())
    if mx > mn:
        acc = (acc - mn) / (mx - mn)
    return np.clip(acc, 0.0, 1.0).astype(np.float32)


def _draw_crow_frame(phase_idx: int, total_phases: int, sharingan: bool) -> np.ndarray:
    """Render one anti-aliased articulated crow BGRA sprite (96x96)."""
    ss = 2
    size = 96 * ss
    cx, cy = size // 2, size // 2
    canvas = np.zeros((size, size, 4), dtype=np.uint8)

    theta = 2.0 * math.pi * (phase_idx / float(total_phases))
    flap = math.sin(theta)       # -1 (upstroke) .. +1 (downstroke)
    sweep = math.cos(theta) * 0.25

    body_dark = (14, 14, 18, 255)
    wing_dark = (18, 18, 24, 255)
    wing_mid = (36, 38, 48, 255)
    feather_edge = (50, 54, 66, 255)

    # 1. Back (far) wing - slightly darker and shifted up/left
    far_wing_y = cy - 4 * ss - int(round(flap * 44 * ss))
    far_wrist_x = cx - int(round((14 + sweep * 8) * ss))
    far_wrist_y = cy - 10 * ss - int(round(flap * 26 * ss))
    far_tip_x = cx - int(round((34 - abs(flap) * 6) * ss))
    far_tip_y = far_wing_y

    far_pts = np.array(
        [
            [cx + 6 * ss, cy - 4 * ss],
            [far_wrist_x, far_wrist_y],
            [far_tip_x, far_tip_y],
            [far_tip_x - 4 * ss, far_tip_y + 7 * ss],
            [far_tip_x + 4 * ss, far_tip_y + 10 * ss],
            [far_wrist_x + 4 * ss, far_wrist_y + 12 * ss],
            [cx - 6 * ss, cy + 4 * ss],
        ],
        dtype=np.int32,
    )
    cv2.fillPoly(canvas, [far_pts], body_dark, lineType=cv2.LINE_AA)

    # 2. Fanned tail feathers (left side of body)
    tail_pts = np.array(
        [
            [cx - 10 * ss, cy + 1 * ss],
            [cx - 34 * ss, cy - 4 * ss],
            [cx - 38 * ss, cy + 1 * ss],
            [cx - 32 * ss, cy + 4 * ss],
            [cx - 37 * ss, cy + 9 * ss],
            [cx - 30 * ss, cy + 11 * ss],
            [cx - 12 * ss, cy + 7 * ss],
        ],
        dtype=np.int32,
    )
    cv2.fillPoly(canvas, [tail_pts], body_dark, lineType=cv2.LINE_AA)

    # 3. Sleek torso & head + pointed beak (facing right)
    cv2.ellipse(
        canvas,
        (cx + 2 * ss, cy + 2 * ss),
        (17 * ss, 8 * ss),
        -10.0,
        0.0,
        360.0,
        body_dark,
        -1,
        lineType=cv2.LINE_AA,
    )
    head_x, head_y = cx + 20 * ss, cy - 4 * ss
    cv2.circle(canvas, (head_x, head_y), 7 * ss, body_dark, -1, lineType=cv2.LINE_AA)
    beak_pts = np.array(
        [
            [head_x + 4 * ss, head_y - 3 * ss],
            [head_x + 16 * ss, head_y + 1 * ss],
            [head_x + 4 * ss, head_y + 4 * ss],
        ],
        dtype=np.int32,
    )
    cv2.fillPoly(canvas, [beak_pts], (24, 24, 30, 255), lineType=cv2.LINE_AA)

    # Subtle slate sheen along upper back
    cv2.ellipse(
        canvas,
        (cx + 4 * ss, cy - 1 * ss),
        (11 * ss, 3 * ss),
        -10.0,
        190.0,
        350.0,
        wing_mid,
        2 * ss,
        lineType=cv2.LINE_AA,
    )

    # 4. Near (foreground) sweeping wing with splayed primary tips
    near_wrist_x = cx + int(round((2 + sweep * 10) * ss))
    near_wrist_y = cy - 4 * ss - int(round(flap * 24 * ss))
    near_tip_x = cx - int(round((22 - abs(flap) * 5) * ss))
    near_tip_y = cy - 2 * ss - int(round(flap * 48 * ss))

    # Splayed primary tip fingers
    tip_dir_y = 1 if flap >= 0 else -1
    near_pts = np.array(
        [
            [cx + 10 * ss, cy - 2 * ss],
            [near_wrist_x, near_wrist_y],
            [near_tip_x, near_tip_y],
            [near_tip_x - 8 * ss, near_tip_y + tip_dir_y * 4 * ss],
            [near_tip_x - 2 * ss, near_tip_y + tip_dir_y * 8 * ss],
            [near_tip_x - 7 * ss, near_tip_y + tip_dir_y * 12 * ss],
            [near_tip_x + 2 * ss, near_tip_y + tip_dir_y * 14 * ss],
            [near_wrist_x - 4 * ss, near_wrist_y + 13 * ss],
            [cx - 5 * ss, cy + 5 * ss],
        ],
        dtype=np.int32,
    )
    cv2.fillPoly(canvas, [near_pts], wing_dark, lineType=cv2.LINE_AA)

    # Wing covert highlight edge for silhouette depth
    cv2.line(
        canvas,
        (cx + 8 * ss, cy - 1 * ss),
        (near_wrist_x, near_wrist_y + 2 * ss),
        feather_edge,
        max(1, ss),
        lineType=cv2.LINE_AA,
    )
    cv2.line(
        canvas,
        (near_wrist_x, near_wrist_y + 2 * ss),
        (near_tip_x + 2 * ss, near_tip_y + tip_dir_y * 3 * ss),
        wing_mid,
        max(1, ss),
        lineType=cv2.LINE_AA,
    )

    if sharingan:
        eye_pt = (head_x + 2 * ss, head_y - 1 * ss)
        cv2.circle(canvas, eye_pt, 3 * ss, (28, 22, 220, 255), -1, lineType=cv2.LINE_AA)
        cv2.circle(canvas, eye_pt, max(1, ss), (105, 110, 255, 255), -1, lineType=cv2.LINE_AA)

    # Downsample to 80x80 (tighter bbox for faster blitting without losing detail)
    return cv2.resize(canvas, (80, 80), interpolation=cv2.INTER_AREA)


def _draw_feather_sprite(variant: int) -> np.ndarray:
    """Render one tapered curved black feather BGRA sprite (40x40)."""
    ss = 2
    size = 40 * ss
    canvas = np.zeros((size, size, 4), dtype=np.uint8)
    cx, cy = size // 2, size // 2
    bend = (-4, 0, 5)[variant % 3] * ss

    pts = np.array(
        [
            [cx - 15 * ss, cy + 2 * ss],
            [cx - 6 * ss, cy - 4 * ss + bend // 2],
            [cx + 6 * ss, cy - 5 * ss + bend],
            [cx + 15 * ss, cy - 1 * ss + bend // 2],
            [cx + 11 * ss, cy + 4 * ss + bend // 2],
            [cx - 2 * ss, cy + 5 * ss],
            [cx - 12 * ss, cy + 4 * ss],
        ],
        dtype=np.int32,
    )
    cv2.fillPoly(canvas, [pts], (18, 18, 24, 245), lineType=cv2.LINE_AA)
    cv2.line(
        canvas,
        (cx - 15 * ss, cy + 2 * ss),
        (cx + 13 * ss, cy + bend // 2),
        (68, 74, 88, 220),
        max(1, ss),
        lineType=cv2.LINE_AA,
    )
    return cv2.resize(canvas, (40, 40), interpolation=cv2.INTER_AREA)


def _draw_smoke_sprite(variant: int) -> np.ndarray:
    """Render a soft ink-black cloud puff BGRA sprite (96x96 for fast half-res compositing)."""
    size = 96
    noise = _generate_value_noise(size, size, seed=100 + variant * 17)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    nx = (xx - size * 0.5) / (size * 0.44)
    ny = (yy - size * 0.5) / (size * 0.44)
    dist = np.sqrt(nx * nx + ny * ny)

    radial = np.clip(1.0 - dist, 0.0, 1.0)
    radial = radial * radial * (3.0 - 2.0 * radial)
    alpha = np.clip(radial * (0.55 + 0.65 * noise) - 0.08, 0.0, 1.0)
    alpha = cv2.GaussianBlur(alpha, (7, 7), 0)

    shade = (14.0 + 26.0 * noise).astype(np.uint8)
    sprite = np.zeros((size, size, 4), dtype=np.uint8)
    sprite[:, :, 0] = shade
    sprite[:, :, 1] = shade
    sprite[:, :, 2] = np.clip(shade.astype(np.int16) + 4, 0, 255).astype(np.uint8)
    sprite[:, :, 3] = np.clip(alpha * 235.0, 0, 255).astype(np.uint8)
    return sprite


def blit_bgra(
    dst_bgr: np.ndarray,
    sprite_bgra: np.ndarray,
    cx: float,
    cy: float,
    scale: float,
    angle_deg: float,
    opacity: float = 1.0,
) -> None:
    """Scale, rotate, ROI-clip, and SIMD alpha-blend a BGRA sprite onto a uint8 BGR frame."""
    if opacity <= 0.01 or scale <= 0.02:
        return

    h, w = dst_bgr.shape[:2]
    sh, sw = sprite_bgra.shape[:2]

    out_w = max(2.0, sw * scale)
    out_h = max(2.0, sh * scale)
    rad = math.radians(angle_deg)
    c_raw = math.cos(rad)
    s_raw = math.sin(rad)
    bw = int(math.ceil(out_w * abs(c_raw) + out_h * abs(s_raw))) + 2
    bh = int(math.ceil(out_w * abs(s_raw) + out_h * abs(c_raw))) + 2

    x0 = int(round(cx)) - bw // 2
    y0 = int(round(cy)) - bh // 2
    x1 = x0 + bw
    y1 = y0 + bh

    if x1 <= 0 or y1 <= 0 or x0 >= w or y0 >= h:
        return

    cos_a = c_raw * scale
    sin_a = s_raw * scale
    scx, scy = sw * 0.5, sh * 0.5
    M = np.array(
        [
            [cos_a, sin_a, bw * 0.5 - cos_a * scx - sin_a * scy],
            [-sin_a, cos_a, bh * 0.5 + sin_a * scx - cos_a * scy],
        ],
        dtype=np.float32,
    )
    warped = cv2.warpAffine(
        sprite_bgra,
        M,
        (bw, bh),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=(0, 0, 0, 0),
    )

    rx0 = max(0, x0)
    ry0 = max(0, y0)
    rx1 = min(w, x1)
    ry1 = min(h, y1)

    sx0 = rx0 - x0
    sy0 = ry0 - y0
    sx1 = sx0 + (rx1 - rx0)
    sy1 = sy0 + (ry1 - ry0)

    if rx1 <= rx0 or ry1 <= ry0:
        return

    patch = warped[sy0:sy1, sx0:sx1]
    b, g, r, a_u8 = cv2.split(patch)
    w1 = a_u8.astype(np.float32) * np.float32(opacity / 255.0)
    w2 = np.float32(1.0) - w1
    roi = np.ascontiguousarray(dst_bgr[ry0:ry1, rx0:rx1])
    src_rgb = cv2.merge((b, g, r))
    dst_bgr[ry0:ry1, rx0:rx1] = cv2.blendLinear(src_rgb, roi, w1, w2)


def _blit_smoke_lowres(
    smoke_rgb: np.ndarray,
    smoke_alpha: np.ndarray,
    sprite_bgra: np.ndarray,
    cx: float,
    cy: float,
    scale: float,
    opacity: float,
    res_scale: float = 0.25,
) -> None:
    """Blit a soft smoke puff into low-res (rgb, alpha) accumulation buffers."""
    if opacity <= 0.01 or scale <= 0.02:
        return
    h, w = smoke_alpha.shape
    out_w = max(4, int(round(160.0 * res_scale * scale)))
    out_h = max(4, int(round(160.0 * res_scale * scale)))

    x0 = int(round(cx * res_scale)) - out_w // 2
    y0 = int(round(cy * res_scale)) - out_h // 2
    x1 = x0 + out_w
    y1 = y0 + out_h
    if x1 <= 0 or y1 <= 0 or x0 >= w or y0 >= h:
        return

    resized = cv2.resize(sprite_bgra, (out_w, out_h), interpolation=cv2.INTER_LINEAR)
    rx0, ry0 = max(0, x0), max(0, y0)
    rx1, ry1 = min(w, x1), min(h, y1)
    sx0, sy0 = rx0 - x0, ry0 - y0
    sx1, sy1 = sx0 + (rx1 - rx0), sy0 + (ry1 - ry0)
    if rx1 <= rx0 or ry1 <= ry0:
        return

    patch = resized[sy0:sy1, sx0:sx1]
    a = patch[:, :, 3].astype(np.float32) * np.float32(opacity / 255.0)
    inv_a = np.float32(1.0) - a

    roi_rgb = np.ascontiguousarray(smoke_rgb[ry0:ry1, rx0:rx1])
    smoke_rgb[ry0:ry1, rx0:rx1] = cv2.blendLinear(
        np.ascontiguousarray(patch[:, :, :3]), roi_rgb, a, inv_a
    )
    roi_a = smoke_alpha[ry0:ry1, rx0:rx1]
    smoke_alpha[ry0:ry1, rx0:rx1] = roi_a * inv_a + a


class KarasuEffectEngine:
    """State machine & particle VFX renderer for Itachi's Karasu Bunshin no Jutsu."""

    VANISH_DURATION = 1.65
    REAPPEAR_DURATION = 1.55

    def __init__(
        self,
        width: int,
        height: int,
        crow_count: int = 75,
        feather_count: int = 55,
        smoke_count: int = 28,
        seed: int = 1337,
    ) -> None:
        self.width = int(width)
        self.height = int(height)
        self.crow_count = int(crow_count)
        self.feather_count = int(feather_count)
        self.smoke_count = int(smoke_count)
        self.rng = np.random.default_rng(seed)

        self.state = EffectState.LIVE
        self._state_start = time.perf_counter()
        self._last_update = self._state_start

        self._captured_live: Optional[np.ndarray] = None
        self._captured_mask: Optional[np.ndarray] = None
        self._crows: List[CrowParticle] = []
        self._feathers: List[FeatherParticle] = []
        self._smokes: List[SmokeParticle] = []

        # Pre-render sprite bank
        self._num_phases = 8
        self._crow_right: List[np.ndarray] = [
            _draw_crow_frame(i, self._num_phases, sharingan=False)
            for i in range(self._num_phases)
        ]
        self._crow_left: List[np.ndarray] = [
            cv2.flip(spr, 1) for spr in self._crow_right
        ]
        self._crow_right_eye: List[np.ndarray] = [
            _draw_crow_frame(i, self._num_phases, sharingan=True)
            for i in range(self._num_phases)
        ]
        self._crow_left_eye: List[np.ndarray] = [
            cv2.flip(spr, 1) for spr in self._crow_right_eye
        ]
        self._feathers_sprites: List[np.ndarray] = [
            _draw_feather_sprite(i) for i in range(3)
        ]
        self._smoke_sprites: List[np.ndarray] = [
            _draw_smoke_sprite(i) for i in range(4)
        ]

        # Pre-compute organic dissolve noise field at half resolution for fast SIMD blending
        self._noise_half = _generate_value_noise(max(12, self.height // 2), max(16, self.width // 2), seed=99)

    def _ensure_noise_shape(self, h: int, w: int) -> None:
        hh, hw = max(12, h // 2), max(16, w // 2)
        if self._noise_half.shape != (hh, hw):
            self.width, self.height = w, h
            self._noise_half = _generate_value_noise(hh, hw, seed=99)

    def _sample_mask_points(
        self,
        mask: np.ndarray,
        count: int,
        center: Tuple[int, int],
    ) -> np.ndarray:
        """Sample (x, y) coordinates inside the person silhouette mask."""
        h, w = mask.shape[:2]
        small = cv2.resize(mask, (160, 90), interpolation=cv2.INTER_NEAREST)
        ys, xs = np.where(small > 0.45)
        if len(xs) >= 15:
            idx = self.rng.integers(0, len(xs), size=count)
            px = xs[idx].astype(np.float32) * (w / 160.0) + self.rng.uniform(-6, 6, count)
            py = ys[idx].astype(np.float32) * (h / 90.0) + self.rng.uniform(-6, 6, count)
        else:
            cx, cy = center
            px = cx + self.rng.normal(0.0, w * 0.10, size=count)
            py = cy + self.rng.normal(0.0, h * 0.18, size=count)
        px = np.clip(px, 0, w - 1)
        py = np.clip(py, 0, h - 1)
        return np.stack([px, py], axis=1)

    def trigger_toggle(
        self,
        live_frame: np.ndarray,
        person_mask: np.ndarray,
        person_center: Tuple[int, int],
        now: Optional[float] = None,
    ) -> bool:
        """Toggle between LIVE -> VANISHING and VANISHED -> REAPPEARING. Returns True if triggered."""
        t = time.perf_counter() if now is None else now
        if self.state == EffectState.LIVE:
            self.start_vanish(live_frame, person_mask, person_center, now=t)
            return True
        if self.state == EffectState.VANISHED:
            self.start_reappear(person_mask, person_center, now=t)
            return True
        return False

    def start_vanish(
        self,
        live_frame: np.ndarray,
        person_mask: np.ndarray,
        person_center: Tuple[int, int],
        now: Optional[float] = None,
    ) -> None:
        t = time.perf_counter() if now is None else now
        self.state = EffectState.VANISHING
        self._state_start = t
        self._last_update = t
        self._captured_live = live_frame.copy()
        self._captured_mask = person_mask.copy()

        h, w = live_frame.shape[:2]
        cx, cy = person_center

        # Spawn crows erupting out of the person's body
        crow_pts = self._sample_mask_points(person_mask, self.crow_count, person_center)
        self._crows = []
        for i in range(self.crow_count):
            sx, sy = float(crow_pts[i, 0]), float(crow_pts[i, 1])
            dx = sx - cx + float(self.rng.normal(0.0, 28.0))
            dy = sy - cy + float(self.rng.normal(-25.0, 28.0))
            ang = math.atan2(dy, dx)
            speed = float(self.rng.uniform(260.0, 680.0))
            vx = math.cos(ang) * speed
            vy = math.sin(ang) * speed - float(self.rng.uniform(60.0, 190.0))
            is_fg = i < max(6, self.crow_count // 10)
            self._crows.append(
                CrowParticle(
                    x=sx,
                    y=sy,
                    vx=vx,
                    vy=vy,
                    ax=math.cos(ang) * float(self.rng.uniform(160.0, 420.0)),
                    ay=-float(self.rng.uniform(80.0, 220.0)),
                    z=float(self.rng.uniform(0.55, 1.05)),
                    vz=float(self.rng.uniform(0.45, 1.35)) if is_fg else float(self.rng.uniform(-0.08, 0.55)),
                    base_scale=float(self.rng.uniform(0.65, 1.15)) if is_fg else float(self.rng.uniform(0.40, 0.88)),
                    angle=float(self.rng.uniform(-18.0, 18.0)),
                    spin=float(self.rng.uniform(-22.0, 22.0)),
                    flap_phase=float(self.rng.uniform(0.0, self._num_phases)),
                    flap_speed=float(self.rng.uniform(14.0, 22.0)),
                    sway_amp=float(self.rng.uniform(20.0, 75.0)),
                    sway_freq=float(self.rng.uniform(3.0, 6.5)),
                    sway_phase=float(self.rng.uniform(0.0, math.tau)),
                    delay=float(self.rng.uniform(0.0, 0.24)),
                    lifetime=float(self.rng.uniform(0.95, 1.55)),
                    sharingan=bool(is_fg and (i % 3 == 0)),
                    mode="outward",
                )
            )

        # Spawn feathers fluttering away
        feather_pts = self._sample_mask_points(person_mask, self.feather_count, person_center)
        self._feathers = []
        for i in range(self.feather_count):
            sx, sy = float(feather_pts[i, 0]), float(feather_pts[i, 1])
            ang = math.atan2(sy - cy, sx - cx) + float(self.rng.uniform(-0.7, 0.7))
            spd = float(self.rng.uniform(90.0, 280.0))
            self._feathers.append(
                FeatherParticle(
                    x=sx,
                    y=sy,
                    vx=math.cos(ang) * spd,
                    vy=math.sin(ang) * spd - float(self.rng.uniform(20.0, 90.0)),
                    angle=float(self.rng.uniform(0.0, 360.0)),
                    spin=float(self.rng.uniform(-140.0, 140.0)),
                    scale=float(self.rng.uniform(0.45, 0.95)),
                    sway_amp=float(self.rng.uniform(25.0, 65.0)),
                    sway_freq=float(self.rng.uniform(2.5, 5.0)),
                    sway_phase=float(self.rng.uniform(0.0, math.tau)),
                    variant=i % 3,
                    delay=float(self.rng.uniform(0.02, 0.35)),
                    lifetime=float(self.rng.uniform(1.0, 1.55)),
                )
            )

        # Spawn dark ink smoke puffs across silhouette
        smoke_pts = self._sample_mask_points(person_mask, self.smoke_count, person_center)
        self._smokes = []
        for i in range(self.smoke_count):
            sx, sy = float(smoke_pts[i, 0]), float(smoke_pts[i, 1])
            self._smokes.append(
                SmokeParticle(
                    x=sx,
                    y=sy,
                    vx=float(self.rng.uniform(-55.0, 55.0)),
                    vy=float(self.rng.uniform(-85.0, -15.0)),
                    start_scale=float(self.rng.uniform(0.55, 0.95)),
                    end_scale=float(self.rng.uniform(1.25, 1.95)),
                    angle=float(self.rng.uniform(0.0, 360.0)),
                    spin=float(self.rng.uniform(-30.0, 30.0)),
                    variant=i % 4,
                    delay=float(self.rng.uniform(0.0, 0.14)),
                    lifetime=float(self.rng.uniform(0.75, 1.15)),
                    max_opacity=float(self.rng.uniform(0.55, 0.85)),
                )
            )

    def start_reappear(
        self,
        person_mask: np.ndarray,
        person_center: Tuple[int, int],
        now: Optional[float] = None,
    ) -> None:
        t = time.perf_counter() if now is None else now
        self.state = EffectState.REAPPEARING
        self._state_start = t
        self._last_update = t

        h, w = person_mask.shape[:2]
        target_pts = self._sample_mask_points(person_mask, self.crow_count, person_center)
        self._crows = []

        for i in range(self.crow_count):
            tx, ty = float(target_pts[i, 0]), float(target_pts[i, 1])
            # Spawn along outer frame perimeter so crows swoop inward
            side = int(self.rng.integers(0, 4))
            pad = 70.0
            if side == 0:  # left
                sx, sy = -pad, float(self.rng.uniform(-pad, h + pad))
            elif side == 1:  # right
                sx, sy = w + pad, float(self.rng.uniform(-pad, h + pad))
            elif side == 2:  # top
                sx, sy = float(self.rng.uniform(-pad, w + pad)), -pad
            else:  # bottom-corners
                sx = float(self.rng.choice([-pad, w + pad]))
                sy = float(self.rng.uniform(0.0, h))

            is_fg = i < max(6, self.crow_count // 10)
            self._crows.append(
                CrowParticle(
                    x=sx,
                    y=sy,
                    vx=tx - sx,
                    vy=ty - sy,
                    ax=0.0,
                    ay=0.0,
                    z=float(self.rng.uniform(0.60, 1.15)),
                    vz=0.0,
                    base_scale=float(self.rng.uniform(0.55, 1.0)) if is_fg else float(self.rng.uniform(0.40, 0.85)),
                    angle=float(self.rng.uniform(-15.0, 15.0)),
                    spin=float(self.rng.uniform(-20.0, 20.0)),
                    flap_phase=float(self.rng.uniform(0.0, self._num_phases)),
                    flap_speed=float(self.rng.uniform(14.0, 21.0)),
                    sway_amp=float(self.rng.uniform(18.0, 65.0)),
                    sway_freq=float(self.rng.uniform(2.5, 5.5)),
                    sway_phase=float(self.rng.uniform(0.0, math.tau)),
                    delay=float(self.rng.uniform(0.0, 0.18)),
                    lifetime=float(self.rng.uniform(1.05, 1.48)),
                    sharingan=bool(is_fg and (i % 3 == 0)),
                    target_x=tx,
                    target_y=ty,
                    start_x=sx,
                    start_y=sy,
                    mode="inward",
                )
            )

        # Feathers & smoke materialize around the target silhouette
        feather_pts = self._sample_mask_points(person_mask, self.feather_count, person_center)
        self._feathers = []
        for i in range(self.feather_count):
            sx, sy = float(feather_pts[i, 0]), float(feather_pts[i, 1])
            self._feathers.append(
                FeatherParticle(
                    x=sx + float(self.rng.normal(0.0, 26.0)),
                    y=sy + float(self.rng.normal(-20.0, 26.0)),
                    vx=float(self.rng.uniform(-110.0, 110.0)),
                    vy=float(self.rng.uniform(-45.0, 80.0)),
                    angle=float(self.rng.uniform(0.0, 360.0)),
                    spin=float(self.rng.uniform(-130.0, 130.0)),
                    scale=float(self.rng.uniform(0.45, 0.90)),
                    sway_amp=float(self.rng.uniform(20.0, 55.0)),
                    sway_freq=float(self.rng.uniform(2.5, 5.0)),
                    sway_phase=float(self.rng.uniform(0.0, math.tau)),
                    variant=i % 3,
                    delay=float(self.rng.uniform(0.32, 0.72)),
                    lifetime=float(self.rng.uniform(0.70, 1.15)),
                )
            )

        smoke_pts = self._sample_mask_points(person_mask, self.smoke_count, person_center)
        self._smokes = []
        for i in range(self.smoke_count):
            sx, sy = float(smoke_pts[i, 0]), float(smoke_pts[i, 1])
            self._smokes.append(
                SmokeParticle(
                    x=sx,
                    y=sy,
                    vx=float(self.rng.uniform(-45.0, 45.0)),
                    vy=float(self.rng.uniform(-65.0, -10.0)),
                    start_scale=float(self.rng.uniform(0.75, 1.2)),
                    end_scale=float(self.rng.uniform(1.35, 2.05)),
                    angle=float(self.rng.uniform(0.0, 360.0)),
                    spin=float(self.rng.uniform(-25.0, 25.0)),
                    variant=i % 4,
                    delay=float(self.rng.uniform(0.28, 0.56)),
                    lifetime=float(self.rng.uniform(0.68, 0.98)),
                    max_opacity=float(self.rng.uniform(0.55, 0.88)),
                )
            )

    def render(
        self,
        live_frame: np.ndarray,
        bg_plate: np.ndarray,
        live_mask: np.ndarray,
        now: Optional[float] = None,
    ) -> np.ndarray:
        """Render the current frame according to the active state machine."""
        t = time.perf_counter() if now is None else now
        dt = max(0.0, min(0.08, t - self._last_update))
        self._last_update = t

        h, w = live_frame.shape[:2]
        self._ensure_noise_shape(h, w)

        if self.state == EffectState.LIVE:
            return live_frame.copy()

        if self.state == EffectState.VANISHED:
            return bg_plate.copy()

        elapsed = max(0.0, t - self._state_start)

        if self.state == EffectState.VANISHING:
            if elapsed >= self.VANISH_DURATION:
                self.state = EffectState.VANISHED
                return bg_plate.copy()

            # Base silhouette dissolve: t=0.08..0.68
            dissolve_t = float(_smoothstep(0.08, 0.68, elapsed))
            src_frame = self._captured_live if self._captured_live is not None else live_frame
            src_mask = self._captured_mask if self._captured_mask is not None else live_mask

            if dissolve_t >= 0.999:
                out = bg_plate.copy()
            elif dissolve_t <= 0.001:
                out = src_frame.copy()
            else:
                # Noise-fractured dissolve at half-res, upscaled cleanly for SIMD blendLinear
                hh, hw = self._noise_half.shape
                small_mask = cv2.resize(src_mask, (hw, hh), interpolation=cv2.INTER_LINEAR)
                threshold = dissolve_t * 1.18 - self._noise_half * 0.25
                remain_half = np.clip(small_mask * (1.0 - _smoothstep(0.0, 0.22, threshold)), 0.0, 1.0).astype(np.float32)
                remain = cv2.resize(remain_half, (w, h), interpolation=cv2.INTER_LINEAR)
                out = cv2.blendLinear(src_frame, bg_plate, remain, np.float32(1.0) - remain)

            # Subtle dramatic crimson-dark flash in first 0.20s
            if elapsed < 0.22:
                flash = math.sin((elapsed / 0.22) * math.pi) * 0.18
                crimson = np.empty_like(out)
                crimson[:, :] = (10, 10, 85)
                w_flash = np.full((h, w), flash, dtype=np.float32)
                out = cv2.blendLinear(crimson, out, w_flash, np.float32(1.0) - w_flash)

            self._step_and_draw_particles(out, elapsed, dt)
            return out

        if self.state == EffectState.REAPPEARING:
            if elapsed >= self.REAPPEAR_DURATION:
                self.state = EffectState.LIVE
                return live_frame.copy()

            # Live person materializes from clean plate under the converging crows (t=0.42..1.08)
            appear_t = float(_smoothstep(0.42, 1.08, elapsed))
            if appear_t <= 0.001:
                out = bg_plate.copy()
            elif appear_t >= 0.999:
                out = live_frame.copy()
            else:
                hh, hw = self._noise_half.shape
                small_mask = cv2.resize(live_mask, (hw, hh), interpolation=cv2.INTER_LINEAR)
                reveal_half = np.clip((appear_t * 1.20 - (1.0 - self._noise_half) * 0.26) * 4.0, 0.0, 1.0)
                alpha_half = np.clip(small_mask * reveal_half, 0.0, 1.0).astype(np.float32)
                alpha_person = cv2.resize(alpha_half, (w, h), interpolation=cv2.INTER_LINEAR)
                out = cv2.blendLinear(live_frame, bg_plate, alpha_person, np.float32(1.0) - alpha_person)
            self._step_and_draw_particles(out, elapsed, dt)
            return out

        return live_frame.copy()

    def _step_and_draw_particles(self, dst_bgr: np.ndarray, elapsed: float, dt: float) -> None:
        """Advance smoke, feathers, and crows, then composite onto dst_bgr back-to-front."""
        h, w = dst_bgr.shape[:2]
        res_scale = 0.25
        lw, lh = max(16, int(round(w * res_scale))), max(12, int(round(h * res_scale)))

        # 1. Dark ink smoke puffs accumulated in quarter-res buffer, then blended once at full-res
        smoke_rgb = np.full((lh, lw, 3), 18, dtype=np.uint8)
        smoke_alpha = np.zeros((lh, lw), dtype=np.float32)
        has_smoke = False
        for s in self._smokes:
            age = elapsed - s.delay
            if age < 0.0 or age > s.lifetime:
                continue
            p = age / s.lifetime
            s.x += s.vx * dt
            s.y += s.vy * dt
            s.angle += s.spin * dt
            scale = s.start_scale + (s.end_scale - s.start_scale) * float(_smoothstep(0.0, 1.0, p))
            fade_in = float(_smoothstep(0.0, 0.22, p))
            fade_out = 1.0 - float(_smoothstep(0.45, 1.0, p))
            opacity = s.max_opacity * fade_in * fade_out
            if opacity > 0.01:
                has_smoke = True
                _blit_smoke_lowres(
                    smoke_rgb,
                    smoke_alpha,
                    self._smoke_sprites[s.variant],
                    s.x,
                    s.y,
                    scale,
                    opacity,
                    res_scale=res_scale,
                )

        if has_smoke:
            full_s_rgb = cv2.resize(smoke_rgb, (w, h), interpolation=cv2.INTER_LINEAR)
            full_s_alpha = np.clip(
                cv2.resize(smoke_alpha, (w, h), interpolation=cv2.INTER_LINEAR),
                0.0,
                0.92,
            )
            dst_bgr[:] = cv2.blendLinear(full_s_rgb, dst_bgr, full_s_alpha, np.float32(1.0) - full_s_alpha)

        # 2. Feathers
        for f in self._feathers:
            age = elapsed - f.delay
            if age < 0.0 or age > f.lifetime:
                continue
            p = age / f.lifetime
            sway_x = math.sin(age * f.sway_freq + f.sway_phase) * f.sway_amp
            f.x += (f.vx + sway_x) * dt
            f.y += (f.vy + 55.0 * age) * dt
            f.angle += f.spin * dt
            opacity = f.opacity * (1.0 - float(_smoothstep(0.65, 1.0, p)))
            blit_bgra(
                dst_bgr,
                self._feathers_sprites[f.variant],
                f.x,
                f.y,
                f.scale,
                f.angle,
                opacity,
            )

        # 3. Crows sorted back-to-front by z depth
        active_crows: List[Tuple[float, CrowParticle, float]] = []
        for c in self._crows:
            age = elapsed - c.delay
            if age < 0.0 or age > c.lifetime:
                continue
            p = age / c.lifetime
            c.flap_phase = (c.flap_phase + c.flap_speed * dt) % self._num_phases

            if c.mode == "outward":
                c.vx += c.ax * dt
                c.vy += c.ay * dt
                sway = math.sin(age * c.sway_freq + c.sway_phase) * c.sway_amp
                c.x += (c.vx + sway) * dt
                c.y += c.vy * dt
                c.z = max(0.30, c.z + c.vz * dt)
                c.angle += c.spin * dt
                opacity = 1.0 - float(_smoothstep(0.72, 1.0, p))
                dir_vx = c.vx
            else:
                # Converge inward during 0..0.62, then scatter outward off-screen
                if p < 0.62:
                    t_in = float(_smoothstep(0.0, 0.62, p))
                    arc_y = math.sin(t_in * math.pi) * c.sway_amp * -0.9
                    c.x = c.start_x + (c.target_x - c.start_x) * t_in
                    c.y = c.start_y + (c.target_y - c.start_y) * t_in + arc_y
                    dir_vx = c.target_x - c.start_x
                    opacity = float(_smoothstep(0.0, 0.14, p))
                else:
                    t_out = (p - 0.62) / 0.38
                    ang = math.atan2(c.target_y - self.height * 0.5, c.target_x - self.width * 0.5)
                    spd = 420.0 + 520.0 * t_out
                    dir_vx = math.cos(ang) * spd
                    c.x += dir_vx * dt
                    c.y += (math.sin(ang) * spd - 160.0) * dt
                    c.z += 0.8 * dt
                    opacity = 1.0 - float(_smoothstep(0.45, 1.0, t_out))

            c.opacity = opacity
            active_crows.append((c.z, c, dir_vx))

        active_crows.sort(key=lambda item: item[0])

        for z, c, dir_vx in active_crows:
            phase_i = int(c.flap_phase) % self._num_phases
            facing_right = dir_vx >= 0.0
            if c.sharingan:
                bank = self._crow_right_eye if facing_right else self._crow_left_eye
            else:
                bank = self._crow_right if facing_right else self._crow_left
            sprite = bank[phase_i]
            scale = c.base_scale * z
            tilt = c.angle if facing_right else -c.angle
            blit_bgra(dst_bgr, sprite, c.x, c.y, scale, tilt, c.opacity)
