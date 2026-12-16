from __future__ import annotations

import math
import time
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

import cv2
import mediapipe as mp
import numpy as np


@dataclass
class TrackingResult:
    """Output of per-frame pose, hand-seal gesture, and person segmentation tracking."""

    person_mask: np.ndarray
    seal_detected: bool
    seal_progress: float
    seal_triggered: bool
    person_center: Tuple[int, int]
    debug_landmarks: Dict[str, Tuple[int, int, float]] = field(default_factory=dict)


class GestureAndMaskTracker:
    """Tracks Naruto-style chest hand-seal gestures and generates a smooth person mask."""

    def __init__(
        self,
        gesture_hold_seconds: float = 0.55,
        cooldown_seconds: float = 2.5,
        process_width: int = 384,
    ) -> None:
        self.gesture_hold_seconds = max(0.15, float(gesture_hold_seconds))
        self.cooldown_seconds = max(0.5, float(cooldown_seconds))
        self.process_width = max(160, int(process_width))

        self._mp_pose = mp.solutions.pose
        self._mp_selfie = mp.solutions.selfie_segmentation

        self.pose = self._mp_pose.Pose(
            static_image_mode=False,
            model_complexity=0,
            smooth_landmarks=True,
            enable_segmentation=False,
            min_detection_confidence=0.5,
            min_tracking_confidence=0.5,
        )
        self.segmentation = self._mp_selfie.SelfieSegmentation(model_selection=1)

        self._morph_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        self._hold_elapsed = 0.0
        self._last_time = time.perf_counter()
        self._cooldown_until = 0.0
        self._was_triggered_while_held = False

    def reset_hold(self) -> None:
        """Reset gesture hold progress and start cooldown after a transition."""
        now = time.perf_counter()
        self._hold_elapsed = 0.0
        self._cooldown_until = now + self.cooldown_seconds
        self._was_triggered_while_held = True

    def trigger_cooldown(self) -> None:
        """Apply cooldown (e.g. after manual trigger) so gesture doesn't immediately re-fire."""
        self._hold_elapsed = 0.0
        self._cooldown_until = time.perf_counter() + self.cooldown_seconds

    def process(
        self,
        frame_bgr: np.ndarray,
        gesture_enabled: bool = True,
        now: Optional[float] = None,
    ) -> TrackingResult:
        """Run downscaled pose + segmentation inference on a BGR frame."""
        h, w = frame_bgr.shape[:2]
        current_time = time.perf_counter() if now is None else now
        dt = max(0.0, min(0.15, current_time - self._last_time))
        self._last_time = current_time

        scale = min(1.0, self.process_width / float(w))
        proc_w = max(64, int(round(w * scale)))
        proc_h = max(64, int(round(h * scale)))

        small_bgr = cv2.resize(frame_bgr, (proc_w, proc_h), interpolation=cv2.INTER_LINEAR)
        small_rgb = cv2.cvtColor(small_bgr, cv2.COLOR_BGR2RGB)
        small_rgb.flags.writeable = False

        seg_res = self.segmentation.process(small_rgb)
        raw_mask = seg_res.segmentation_mask
        if raw_mask is None:
            person_mask = np.zeros((h, w), dtype=np.float32)
        else:
            # Clean speckles at small resolution, then upscale and feather softly
            cleaned = np.clip(raw_mask.astype(np.float32), 0.0, 1.0)
            binary = (cleaned > 0.45).astype(np.uint8) * 255
            binary = cv2.morphologyEx(binary, cv2.MORPH_OPEN, self._morph_kernel)
            binary = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, self._morph_kernel)
            soft_small = np.maximum(cleaned * 0.45, (binary.astype(np.float32) / 255.0))
            soft_small = np.clip((soft_small - 0.25) / 0.70, 0.0, 1.0)
            person_mask = cv2.resize(soft_small, (w, h), interpolation=cv2.INTER_LINEAR)
            person_mask = cv2.GaussianBlur(person_mask, (15, 15), 0)
            person_mask = np.clip(person_mask, 0.0, 1.0).astype(np.float32)

        person_center = self._compute_mask_center(person_mask, w, h)

        seal_detected = False
        debug_landmarks: Dict[str, Tuple[int, int, float]] = {}

        if gesture_enabled:
            pose_res = self.pose.process(small_rgb)
            if pose_res.pose_landmarks is not None:
                seal_detected, debug_landmarks = self._evaluate_hand_seal(
                    pose_res.pose_landmarks.landmark, w, h
                )

        in_cooldown = current_time < self._cooldown_until
        seal_triggered = False

        if not gesture_enabled:
            self._hold_elapsed = 0.0
            self._was_triggered_while_held = False
        elif in_cooldown:
            self._hold_elapsed = 0.0
        else:
            if seal_detected:
                if not self._was_triggered_while_held:
                    self._hold_elapsed += dt
                    if self._hold_elapsed >= self.gesture_hold_seconds:
                        seal_triggered = True
                        self._was_triggered_while_held = True
                        self._hold_elapsed = 0.0
                        self._cooldown_until = current_time + self.cooldown_seconds
            else:
                # Gentle decay tolerates brief 1-2 frame landmark flickers
                self._was_triggered_while_held = False
                self._hold_elapsed = max(0.0, self._hold_elapsed - dt * 1.8)

        seal_progress = float(np.clip(self._hold_elapsed / self.gesture_hold_seconds, 0.0, 1.0))

        return TrackingResult(
            person_mask=person_mask,
            seal_detected=seal_detected,
            seal_progress=seal_progress,
            seal_triggered=seal_triggered,
            person_center=person_center,
            debug_landmarks=debug_landmarks,
        )

    def _evaluate_hand_seal(
        self,
        lm_list,
        frame_w: int,
        frame_h: int,
    ) -> Tuple[bool, Dict[str, Tuple[int, int, float]]]:
        """Check whether both hands are joined at chest/chin height like a Naruto hand seal."""
        PL = self._mp_pose.PoseLandmark
        nose = lm_list[PL.NOSE]
        ls = lm_list[PL.LEFT_SHOULDER]
        rs = lm_list[PL.RIGHT_SHOULDER]
        lw = lm_list[PL.LEFT_WRIST]
        rw = lm_list[PL.RIGHT_WRIST]
        li = lm_list[PL.LEFT_INDEX]
        ri = lm_list[PL.RIGHT_INDEX]

        debug_pts: Dict[str, Tuple[int, int, float]] = {
            "nose": (int(nose.x * frame_w), int(nose.y * frame_h), float(nose.visibility)),
            "l_shoulder": (int(ls.x * frame_w), int(ls.y * frame_h), float(ls.visibility)),
            "r_shoulder": (int(rs.x * frame_w), int(rs.y * frame_h), float(rs.visibility)),
            "l_wrist": (int(lw.x * frame_w), int(lw.y * frame_h), float(lw.visibility)),
            "r_wrist": (int(rw.x * frame_w), int(rw.y * frame_h), float(rw.visibility)),
            "l_index": (int(li.x * frame_w), int(li.y * frame_h), float(li.visibility)),
            "r_index": (int(ri.x * frame_w), int(ri.y * frame_h), float(ri.visibility)),
        }

        if min(ls.visibility, rs.visibility, lw.visibility, rw.visibility) < 0.45:
            return False, debug_pts

        sw = math.hypot(ls.x - rs.x, ls.y - rs.y)
        if sw < 0.08:
            return False, debug_pts

        wd = math.hypot(lw.x - rw.x, lw.y - rw.y) / sw

        use_index = min(li.visibility, ri.visibility) >= 0.4
        if use_index:
            id_ = math.hypot(li.x - ri.x, li.y - ri.y) / sw
            hand_mid_x = 0.25 * (lw.x + rw.x + li.x + ri.x)
            hand_mid_y = 0.25 * (lw.y + rw.y + li.y + ri.y)
        else:
            id_ = 999.0
            hand_mid_x = 0.5 * (lw.x + rw.x)
            hand_mid_y = 0.5 * (lw.y + rw.y)

        shoulder_mid_x = 0.5 * (ls.x + rs.x)
        shoulder_mid_y = 0.5 * (ls.y + rs.y)

        hands_together = (wd < 0.52) or (id_ < 0.38)
        in_chest_band = (nose.y - 0.15 * sw) <= hand_mid_y <= (shoulder_mid_y + 0.85 * sw)
        centered_on_torso = abs(hand_mid_x - shoulder_mid_x) <= 0.75 * sw

        return bool(hands_together and in_chest_band and centered_on_torso), debug_pts

    @staticmethod
    def _compute_mask_center(mask: np.ndarray, w: int, h: int) -> Tuple[int, int]:
        """Compute centroid of the active person mask at reduced resolution for speed."""
        small = cv2.resize(mask, (160, 90), interpolation=cv2.INTER_NEAREST)
        ys, xs = np.where(small > 0.5)
        if len(xs) < 20:
            return (w // 2, h // 2)
        cx = int(np.mean(xs) * (w / 160.0))
        cy = int(np.mean(ys) * (h / 90.0))
        return (max(0, min(w - 1, cx)), max(0, min(h - 1, cy)))

    def close(self) -> None:
        """Release MediaPipe resources."""
        self.pose.close()
        self.segmentation.close()
