from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np

from effects import EffectState, KarasuEffectEngine
from tracker import GestureAndMaskTracker, TrackingResult

APP_DIR = Path(__file__).resolve().parent
CONFIG_PATH = APP_DIR / "config.json"
BG_PLATE_PATH = APP_DIR / "bg_plate.png"
SCRATCH_DIR = Path(
    r"C:\Users\dhavi\.gemini\antigravity\brain\ab0cdd85-d54b-4e21-b237-1fc444acf3d9\scratch"
)


def load_config(path: Path = CONFIG_PATH) -> Dict:
    defaults = {
        "camera_index": 0,
        "width": 1280,
        "height": 720,
        "fps": 30,
        "mirror": True,
        "virtual_cam": False,
        "gesture_hold_seconds": 0.55,
        "cooldown_seconds": 2.5,
        "crow_count": 75,
        "feather_count": 55,
        "smoke_count": 28,
        "show_hud": True,
    }
    if path.exists():
        try:
            with path.open("r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict):
                defaults.update(data)
        except Exception as exc:
            print(f"[WARN] Gagal membaca config.json ({exc}), memakai default.")
    return defaults


def open_camera(
    index: int,
    width: int,
    height: int,
    fps: int,
) -> Optional[cv2.VideoCapture]:
    """Open Windows webcam reliably using CAP_DSHOW first, then default backend."""
    backends = [cv2.CAP_DSHOW, cv2.CAP_ANY] if os.name == "nt" else [cv2.CAP_ANY]
    for backend in backends:
        cap = cv2.VideoCapture(index, backend)
        if not cap.isOpened():
            cap.release()
            continue
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, float(width))
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, float(height))
        cap.set(cv2.CAP_PROP_FPS, float(fps))
        cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)

        ok, frame = cap.read()
        if ok and frame is not None and frame.size > 0:
            return cap
        cap.release()
    return None


def make_fallback_bg_plate(frame: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """Create an emergency inpainted+blurred clean plate if user hasn't captured B/N yet."""
    binary = (mask > 0.35).astype(np.uint8) * 255
    dilated = cv2.dilate(binary, np.ones((21, 21), np.uint8), iterations=1)
    small_h, small_w = max(90, frame.shape[0] // 4), max(160, frame.shape[1] // 4)
    small_frame = cv2.resize(frame, (small_w, small_h), interpolation=cv2.INTER_AREA)
    small_mask = cv2.resize(dilated, (small_w, small_h), interpolation=cv2.INTER_NEAREST)
    inpainted = cv2.inpaint(small_frame, small_mask, 7, cv2.INPAINT_TELEA)
    blurred = cv2.GaussianBlur(inpainted, (15, 15), 0)
    up = cv2.resize(blurred, (frame.shape[1], frame.shape[0]), interpolation=cv2.INTER_LINEAR)
    m3 = (dilated.astype(np.float32) / 255.0)
    m3 = cv2.GaussianBlur(m3, (25, 25), 0)[:, :, None]
    out = frame.astype(np.float32) * (1.0 - m3) + up.astype(np.float32) * m3
    return np.clip(out, 0, 255).astype(np.uint8)


def draw_debug_overlay(frame: np.ndarray, track: TrackingResult) -> np.ndarray:
    """Visualize person mask tint and pose landmarks on preview frame only."""
    vis = frame.copy()
    mask_u8 = np.clip(track.person_mask * 120.0, 0, 120).astype(np.uint8)
    overlay = vis.copy()
    overlay[:, :, 2] = np.maximum(overlay[:, :, 2], mask_u8)
    vis = cv2.addWeighted(vis, 0.72, overlay, 0.28, 0.0)

    pts = track.debug_landmarks
    connections = [
        ("l_shoulder", "r_shoulder"),
        ("l_shoulder", "l_wrist"),
        ("r_shoulder", "r_wrist"),
        ("l_wrist", "l_index"),
        ("r_wrist", "r_index"),
    ]
    for a, b in connections:
        if a in pts and b in pts and pts[a][2] > 0.35 and pts[b][2] > 0.35:
            cv2.line(vis, pts[a][:2], pts[b][:2], (0, 220, 255), 2, cv2.LINE_AA)

    for name, (px, py, vis_score) in pts.items():
        if vis_score > 0.35:
            color = (0, 255, 120) if track.seal_detected else (0, 180, 255)
            cv2.circle(vis, (px, py), 6, color, -1, cv2.LINE_AA)
            cv2.putText(
                vis,
                name,
                (px + 8, py - 6),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.42,
                (235, 235, 235),
                1,
                cv2.LINE_AA,
            )
    return vis


def draw_hud(
    preview: np.ndarray,
    state: EffectState,
    has_bg_plate: bool,
    gesture_enabled: bool,
    track: TrackingResult,
    fps_val: float,
    vcam_active: bool,
    countdown_left: Optional[float] = None,
    capturing_bg: bool = False,
    toast_text: str = "",
) -> np.ndarray:
    """Draw clean status HUD on local preview window (never sent to virtual camera)."""
    h, w = preview.shape[:2]

    # Top translucent banner
    banner = preview.copy()
    cv2.rectangle(banner, (14, 14), (w - 14, 78), (12, 12, 18), -1)
    cv2.addWeighted(banner, 0.62, preview, 0.38, 0.0, preview)
    cv2.rectangle(preview, (14, 14), (w - 14, 78), (55, 55, 72), 1)

    state_colors = {
        EffectState.LIVE: (80, 230, 120),
        EffectState.VANISHING: (60, 90, 255),
        EffectState.VANISHED: (80, 80, 240),
        EffectState.REAPPEARING: (60, 200, 255),
    }
    cv2.circle(preview, (34, 38), 7, state_colors[state], -1, cv2.LINE_AA)
    vcam_label = "VCAM: ON" if vcam_active else "DEMO KAMERA"
    header = f"KARASU BUNSHIN  |  STATE: {state.value}  |  {vcam_label}  |  {fps_val:.1f} FPS"
    cv2.putText(preview, header, (50, 44), cv2.FONT_HERSHEY_SIMPLEX, 0.58, (245, 245, 250), 2, cv2.LINE_AA)

    bg_status = "BG Plate: SIAP" if has_bg_plate else "BG Plate: BELUM ADA (Tekan B lalu minggir!)"
    gest_status = f"Hand Seal: {'ON' if gesture_enabled else 'OFF'}"
    sub = f"{bg_status}   |   {gest_status}   |   [B] Capture BG  [V/Space] Toggle  [G] Seal  [H] HUD  [D] Debug  [C] Cam  [Q] Keluar"
    sub_color = (180, 235, 190) if has_bg_plate else (100, 190, 255)
    cv2.putText(preview, sub, (28, 68), cv2.FONT_HERSHEY_SIMPLEX, 0.44, sub_color, 1, cv2.LINE_AA)

    # Hand-seal charge bar when holding seal
    if gesture_enabled and track.seal_progress > 0.02 and state in (EffectState.LIVE, EffectState.VANISHED):
        bar_w = 300
        bx0 = (w - bar_w) // 2
        by0 = h - 54
        cv2.rectangle(preview, (bx0, by0), (bx0 + bar_w, by0 + 22), (20, 20, 28), -1)
        fill_w = int(bar_w * min(1.0, track.seal_progress))
        cv2.rectangle(preview, (bx0, by0), (bx0 + fill_w, by0 + 22), (40, 45, 235), -1)
        cv2.rectangle(preview, (bx0, by0), (bx0 + bar_w, by0 + 22), (210, 210, 225), 1)
        cv2.putText(
            preview,
            "JUTSU SEAL...",
            (bx0 + 92, by0 - 8),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.55,
            (95, 110, 255),
            2,
            cv2.LINE_AA,
        )

    # Countdown / capturing overlay
    if countdown_left is not None:
        sec = max(1, int(math.ceil(countdown_left)))
        msg = f"Minggir sebentar... {sec}"
        (tw, _), _ = cv2.getTextSize(msg, cv2.FONT_HERSHEY_SIMPLEX, 1.35, 3)
        cv2.putText(preview, msg, ((w - tw) // 2, h // 2), cv2.FONT_HERSHEY_SIMPLEX, 1.35, (0, 0, 0), 6, cv2.LINE_AA)
        cv2.putText(preview, msg, ((w - tw) // 2, h // 2), cv2.FONT_HERSHEY_SIMPLEX, 1.35, (90, 225, 255), 3, cv2.LINE_AA)
    elif capturing_bg:
        msg = "Merekam background kosong..."
        (tw, _), _ = cv2.getTextSize(msg, cv2.FONT_HERSHEY_SIMPLEX, 1.0, 2)
        cv2.putText(preview, msg, ((w - tw) // 2, h // 2), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 0, 0), 5, cv2.LINE_AA)
        cv2.putText(preview, msg, ((w - tw) // 2, h // 2), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (120, 255, 160), 2, cv2.LINE_AA)
    elif toast_text:
        (tw, _), _ = cv2.getTextSize(toast_text, cv2.FONT_HERSHEY_SIMPLEX, 0.72, 2)
        cv2.putText(preview, toast_text, ((w - tw) // 2, 116), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (0, 0, 0), 4, cv2.LINE_AA)
        cv2.putText(preview, toast_text, ((w - tw) // 2, 116), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (130, 240, 255), 2, cv2.LINE_AA)

    return preview


def run_self_test(cfg: Dict) -> int:
    """Headless verification: imports, MediaPipe Pose/Segmentation, full VFX cycle, and camera check."""
    print("=== KARASU BUNSHIN SELF-TEST ===")
    import math as _m  # noqa: F401
    import mediapipe as mp
    import pyvirtualcam  # noqa: F401

    print(f"[OK] OpenCV {cv2.__version__}, NumPy {np.__version__}, MediaPipe {mp.__version__}, pyvirtualcam ready")

    w, h = int(cfg["width"]), int(cfg["height"])
    SCRATCH_DIR.mkdir(parents=True, exist_ok=True)

    tracker = GestureAndMaskTracker(
        gesture_hold_seconds=cfg["gesture_hold_seconds"],
        cooldown_seconds=cfg["cooldown_seconds"],
    )
    engine = KarasuEffectEngine(
        width=w,
        height=h,
        crow_count=cfg["crow_count"],
        feather_count=cfg["feather_count"],
        smoke_count=cfg["smoke_count"],
    )

    # Synthetic room background & person silhouette for deterministic rendering benchmark
    bg = np.zeros((h, w, 3), dtype=np.uint8)
    bg[:, :] = (46, 56, 68)
    cv2.rectangle(bg, (0, int(h * 0.68)), (w, h), (38, 44, 52), -1)
    cv2.rectangle(bg, (90, 80), (340, 360), (74, 88, 102), -1)
    cv2.rectangle(bg, (960, 100), (1180, 420), (64, 72, 84), -1)

    live = bg.copy()
    mask = np.zeros((h, w), dtype=np.float32)
    cv2.ellipse(live, (w // 2, int(h * 0.74)), (165, 225), 0, 0, 360, (35, 35, 42), -1)
    cv2.circle(live, (w // 2, int(h * 0.36)), 82, (165, 185, 215), -1)
    cv2.ellipse(mask, (w // 2, int(h * 0.74)), (165, 225), 0, 0, 360, 1.0, -1)
    cv2.circle(mask, (w // 2, int(h * 0.36)), 82, 1.0, -1)
    mask = cv2.GaussianBlur(mask, (15, 15), 0)

    # 1. Verify MediaPipe Pose + Segmentation inference runs cleanly
    t0 = time.perf_counter()
    tr = tracker.process(live, gesture_enabled=True, now=0.0)
    t_track_ms = (time.perf_counter() - t0) * 1000.0
    print(f"[OK] MediaPipe Pose + Segmentation inference: {t_track_ms:.1f} ms (mask shape={tr.person_mask.shape})")

    # 2. Simulate full LIVE -> VANISHING -> VANISHED -> REAPPEARING -> LIVE cycle
    sim_t = 1.0
    center = (w // 2, int(h * 0.55))
    out_live = engine.render(live, bg, mask, now=sim_t)
    assert engine.state == EffectState.LIVE

    engine.start_vanish(live, mask, center, now=sim_t)
    render_times: List[float] = []
    saved_vanishing = False
    for step in range(1, 60):
        sim_t += 1.0 / 30.0
        rt0 = time.perf_counter()
        frame = engine.render(live, bg, mask, now=sim_t)
        render_times.append((time.perf_counter() - rt0) * 1000.0)
        if not saved_vanishing and step == 14:
            cv2.imwrite(str(SCRATCH_DIR / "self_test_vanishing.png"), frame)
            saved_vanishing = True
        if engine.state == EffectState.VANISHED:
            break

    assert engine.state == EffectState.VANISHED, f"Expected VANISHED, got {engine.state}"
    vanished_frame = engine.render(live, bg, mask, now=sim_t + 0.05)
    cv2.imwrite(str(SCRATCH_DIR / "self_test_vanished.png"), vanished_frame)

    engine.start_reappear(mask, center, now=sim_t + 0.10)
    sim_t += 0.10
    saved_reappear = False
    for step in range(1, 60):
        sim_t += 1.0 / 30.0
        rt0 = time.perf_counter()
        frame = engine.render(live, bg, mask, now=sim_t)
        render_times.append((time.perf_counter() - rt0) * 1000.0)
        if not saved_reappear and step == 18:
            cv2.imwrite(str(SCRATCH_DIR / "self_test_reappearing.png"), frame)
            saved_reappear = True
        if engine.state == EffectState.LIVE:
            break

    assert engine.state == EffectState.LIVE, f"Expected LIVE, got {engine.state}"
    avg_ms = float(np.mean(render_times))
    max_ms = float(np.max(render_times))
    print(f"[OK] VFX cycle complete: avg={avg_ms:.2f} ms/frame ({1000.0 / max(avg_ms, 0.1):.1f} FPS), max={max_ms:.2f} ms")
    print(f"[OK] Saved preview PNGs to {SCRATCH_DIR}")

    # 3. Verify camera 0 opens and reads a valid frame
    cap = open_camera(int(cfg["camera_index"]), w, h, int(cfg["fps"]))
    if cap is None:
        print(f"[FAIL] Tidak bisa membuka kamera index {cfg['camera_index']}")
        tracker.close()
        return 1
    ok, cam_frame = cap.read()
    cap.release()
    tracker.close()
    if not ok or cam_frame is None or cam_frame.size == 0:
        print("[FAIL] Kamera terbuka tapi gagal membaca frame")
        return 1
    print(f"[OK] Kamera index {cfg['camera_index']} siap: frame {cam_frame.shape[1]}x{cam_frame.shape[0]}")
    print("=== SELF-TEST PASSED ===")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Itachi Karasu Bunshin Webcam Demo")
    parser.add_argument("--camera", type=int, default=None, help="Override camera index")
    parser.add_argument("--virtual-cam", action="store_true", help="Enable OBS Virtual Camera output")
    parser.add_argument("--no-mirror", action="store_true", help="Disable horizontal mirror")
    parser.add_argument("--self-test", action="store_true", help="Run headless verification and exit")
    args = parser.parse_args()

    cfg = load_config()
    if args.camera is not None:
        cfg["camera_index"] = args.camera
    if args.virtual_cam:
        cfg["virtual_cam"] = True
    if args.no_mirror:
        cfg["mirror"] = False

    if args.self_test:
        return run_self_test(cfg)

    cam_idx = int(cfg["camera_index"])
    req_w = int(cfg["width"])
    req_h = int(cfg["height"])
    req_fps = int(cfg["fps"])
    mirror = bool(cfg["mirror"])
    show_hud = bool(cfg["show_hud"])
    gesture_enabled = True
    debug_mode = False

    cap = open_camera(cam_idx, req_w, req_h, req_fps)
    if cap is None:
        print(f"[ERROR] Gagal membuka kamera index {cam_idx}. Coba cek koneksi webcam atau parameter --camera.")
        return 1

    ok, first_frame = cap.read()
    if not ok or first_frame is None:
        print("[ERROR] Gagal membaca frame pertama dari kamera.")
        cap.release()
        return 1

    h, w = first_frame.shape[:2]
    print(f"[INFO] Kamera {cam_idx} aktif pada resolusi {w}x{h}")

    tracker = GestureAndMaskTracker(
        gesture_hold_seconds=float(cfg["gesture_hold_seconds"]),
        cooldown_seconds=float(cfg["cooldown_seconds"]),
    )
    engine = KarasuEffectEngine(
        width=w,
        height=h,
        crow_count=int(cfg["crow_count"]),
        feather_count=int(cfg["feather_count"]),
        smoke_count=int(cfg["smoke_count"]),
    )

    bg_plate: Optional[np.ndarray] = None
    if BG_PLATE_PATH.exists():
        loaded_bg = cv2.imread(str(BG_PLATE_PATH))
        if loaded_bg is not None and loaded_bg.shape[:2] == (h, w):
            bg_plate = loaded_bg
            print("[INFO] bg_plate.png dimuat otomatis.")

    vcam = None
    if cfg["virtual_cam"]:
        try:
            import pyvirtualcam

            vcam = pyvirtualcam.Camera(
                width=w,
                height=h,
                fps=req_fps,
                fmt=pyvirtualcam.PixelFormat.RGB,
            )
            print(f"[INFO] Virtual Camera aktif: {vcam.device} (pilih kamera ini di Google Meet)")
        except Exception as exc:
            print(
                "\n[WARN] Virtual Camera (OBS Virtual Camera) belum tersedia atau gagal dijalankan:\n"
                f"       {exc}\n"
                "       Untuk memakai di Google Meet nanti:\n"
                "       1. Install OBS Studio (https://obsproject.com/)\n"
                "       2. Jalankan OBS sekali lalu klik 'Start Virtual Camera' (atau pastikan OBS Virtual Camera terpasang)\n"
                "       3. Jalankan run_meet.bat lalu pilih 'OBS Virtual Camera' di Google Meet.\n"
                "       Program tetap lanjut berjalan dalam mode Demo Kamera biasa.\n"
            )
            vcam = None

    win_name = "Karasu Bunshin - Demo Kamera"
    cv2.namedWindow(win_name, cv2.WINDOW_NORMAL)
    cv2.resizeWindow(win_name, min(1280, w), min(720, h))

    countdown_end: Optional[float] = None
    capturing_bg = False
    bg_target_frames = 20
    bg_accum: Optional[np.ndarray] = None
    bg_count = 0

    toast_text = ""
    toast_until = 0.0
    fps_smooth = float(req_fps)
    prev_t = time.perf_counter()

    try:
        while True:
            ok, raw_frame = cap.read()
            if not ok or raw_frame is None:
                time.sleep(0.01)
                continue

            if mirror:
                raw_frame = cv2.flip(raw_frame, 1)

            now = time.perf_counter()
            dt = max(1e-4, now - prev_t)
            prev_t = now
            fps_smooth = fps_smooth * 0.90 + (1.0 / dt) * 0.10

            # Handle background countdown & averaging
            countdown_left: Optional[float] = None
            if countdown_end is not None:
                rem = countdown_end - now
                if rem > 0:
                    countdown_left = rem
                else:
                    countdown_end = None
                    capturing_bg = True
                    bg_accum = np.zeros((h, w, 3), dtype=np.float32)
                    bg_count = 0

            if capturing_bg and bg_accum is not None:
                bg_accum += raw_frame.astype(np.float32)
                bg_count += 1
                if bg_count >= bg_target_frames:
                    bg_plate = np.clip(bg_accum / float(bg_count), 0, 255).astype(np.uint8)
                    cv2.imwrite(str(BG_PLATE_PATH), bg_plate)
                    capturing_bg = False
                    bg_accum = None
                    toast_text = "Background kosong tersimpan!"
                    toast_until = now + 2.2

            track = tracker.process(
                raw_frame,
                gesture_enabled=gesture_enabled and (not capturing_bg) and (countdown_left is None),
                now=now,
            )

            # Auto trigger on hand seal hold
            if track.seal_triggered and engine.state in (EffectState.LIVE, EffectState.VANISHED):
                if bg_plate is None:
                    active_bg = make_fallback_bg_plate(raw_frame, track.person_mask)
                    toast_text = "Tips: Tekan [B] saat ruangan kosong biar lebih bersih!"
                    toast_until = now + 3.0
                else:
                    active_bg = bg_plate
                engine.trigger_toggle(raw_frame, track.person_mask, track.person_center, now=now)

            effective_bg = bg_plate if bg_plate is not None else raw_frame
            clean_output = engine.render(raw_frame, effective_bg, track.person_mask, now=now)

            # Virtual camera receives ONLY clean output (never HUD or debug markers)
            if vcam is not None:
                rgb_out = cv2.cvtColor(clean_output, cv2.COLOR_BGR2RGB)
                vcam.send(rgb_out)
                vcam.sleep_until_next_frame()

            preview = clean_output.copy()
            if debug_mode:
                preview = draw_debug_overlay(preview, track)
            if show_hud:
                active_toast = toast_text if now < toast_until else ""
                preview = draw_hud(
                    preview=preview,
                    state=engine.state,
                    has_bg_plate=(bg_plate is not None),
                    gesture_enabled=gesture_enabled,
                    track=track,
                    fps_val=fps_smooth,
                    vcam_active=(vcam is not None),
                    countdown_left=countdown_left,
                    capturing_bg=capturing_bg,
                    toast_text=active_toast,
                )

            cv2.imshow(win_name, preview)
            key = cv2.waitKey(1) & 0xFF

            if key in (ord("q"), ord("Q"), 27):  # Q or Esc
                break
            elif key in (ord("b"), ord("B")):
                if not capturing_bg:
                    countdown_end = now + 3.0
                    bg_target_frames = 20
                    toast_text = ""
            elif key in (ord("n"), ord("N")):
                if not capturing_bg:
                    countdown_end = None
                    capturing_bg = True
                    bg_target_frames = 15
                    bg_accum = np.zeros((h, w, 3), dtype=np.float32)
                    bg_count = 0
            elif key in (ord("v"), ord("V"), 32):  # V or Space
                if engine.state in (EffectState.LIVE, EffectState.VANISHED):
                    if bg_plate is None and engine.state == EffectState.LIVE:
                        bg_plate = make_fallback_bg_plate(raw_frame, track.person_mask)
                        toast_text = "Background darurat dipakai - tekan [B] untuk background asli!"
                        toast_until = now + 3.2
                    tracker.trigger_cooldown()
                    engine.trigger_toggle(raw_frame, track.person_mask, track.person_center, now=now)
            elif key in (ord("g"), ord("G")):
                gesture_enabled = not gesture_enabled
                toast_text = f"Hand Seal Auto: {'ON' if gesture_enabled else 'OFF'}"
                toast_until = now + 1.8
            elif key in (ord("h"), ord("H")):
                show_hud = not show_hud
            elif key in (ord("d"), ord("D")):
                debug_mode = not debug_mode
            elif key in (ord("c"), ord("C")):
                next_idx = (cam_idx + 1) % 4
                new_cap = open_camera(next_idx, req_w, req_h, req_fps)
                if new_cap is not None:
                    cap.release()
                    cap = new_cap
                    cam_idx = next_idx
                    toast_text = f"Pindah ke Kamera {cam_idx}"
                    toast_until = now + 1.8
                else:
                    toast_text = f"Kamera {next_idx} tidak tersedia"
                    toast_until = now + 1.8

    finally:
        cap.release()
        tracker.close()
        if vcam is not None:
            vcam.close()
        cv2.destroyAllWindows()

    return 0


if __name__ == "__main__":
    import math
    sys.exit(main())
