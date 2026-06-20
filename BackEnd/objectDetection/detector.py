"""
ParkSense - Computer Vision Detector
-------------------------------------
One CameraDetector instance = one CCTV feed.
Pipeline: Video -> Mask -> YOLO11 -> SORT -> Counting -> Speed -> Congestion

Each detector runs in its own background thread (started from FastAPI) and
continuously writes its latest results into a shared dict that the API reads
from. There is no queue, no broker, no websocket - just a dict update each
frame, guarded by a lock.
"""

import threading
import time
import cv2
import numpy as np
from ultralytics import YOLO
from sort import SortTracker as Sort
import torch

# Clean up diagnostic lines so it doesn't crash on CPU-only machines
print("CUDA Available:", torch.cuda.is_available())
if torch.cuda.is_available():
    print(torch.cuda.get_device_name(0))
else:
    print("No CUDA hardware detected. Running in CPU mode.")

# ---------------------------------------------------------------------------
# Shared state - imported by main.py
# ---------------------------------------------------------------------------
# Lock protects traffic_status since two camera threads write to it
# concurrently and the FastAPI endpoint reads from it.
status_lock = threading.Lock()

traffic_status = {
    "camera1": {
        "vehicle_count": 0,
        "slow_vehicle_count": 0,
        "status": "NORMAL",
        "officer_required": False,
    },
    "camera2": {
        "vehicle_count": 0,
        "slow_vehicle_count": 0,
        "status": "NORMAL",
        "officer_required": False,
    },
}

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------
COCO_CLASS_NAMES = [
    "person", "bicycle", "car", "motorbike", "aeroplane", "bus", "train", "truck", "boat",
    "traffic light", "fire hydrant", "stop sign", "parking meter", "bench", "bird", "cat",
    "dog", "horse", "sheep", "cow", "elephant", "bear", "zebra", "giraffe", "backpack",
    "umbrella", "handbag", "tie", "suitcase", "frisbee", "skis", "snowboard",
    "sports ball", "kite", "baseball bat", "baseball glove", "skateboard",
    "surfboard", "tennis racket", "bottle", "wine glass", "cup", "fork",
    "knife", "spoon", "bowl", "banana", "apple", "sandwich", "orange",
    "broccoli", "carrot", "hot dog", "pizza", "donut", "cake", "chair",
    "sofa", "pottedplant", "bed", "diningtable", "toilet", "tvmonitor",
    "laptop", "mouse", "remote", "keyboard", "cell phone", "microwave",
    "oven", "toaster", "sink", "refrigerator", "book", "clock", "vase",
    "scissors", "teddy bear", "hair drier", "toothbrush",
]

VEHICLE_CLASSES = ["car", "motorbike", "bus", "truck"]
CONFIDENCE_THRESHOLD = 0.4
SLOW_SPEED_THRESHOLD = 15        # pixel-speed cutoff for "slow"
CONGESTION_VEHICLE_THRESHOLD = 5  # slow vehicles needed to trigger congestion

# One shared YOLO model instance for both camera threads (saves memory/load
# time - ultralytics inference is thread-safe enough for this hackathon use).
_model = None
_model_lock = threading.Lock()


def get_model():
    global _model
    with _model_lock:
        if _model is None:
            _model = YOLO("yolo11s.pt")

        print("CUDA Available:", torch.cuda.is_available())

        if torch.cuda.is_available():
            _model.to("cuda")
            print("Running on GPU")
        else:
            _model.to("cpu")
            print("Running on CPU")

    return _model


class CameraDetector:
    """
    Runs the full CV pipeline for a single camera feed in a loop:
        Video -> Mask -> YOLO -> SORT -> Counting -> Speed -> Congestion

    Call `.start()` to launch the background thread. The thread loops the
    video file forever (restarting at frame 0 on end) to simulate a
    continuous CCTV stream.
    """

    def __init__(self, camera_id: str, video_path: str, mask_path: str):
        self.camera_id = camera_id
        self.video_path = video_path
        self.mask_path = mask_path

        self.tracker = Sort(max_age=20, min_hits=2, iou_threshold=0.3)
        self.vehicle_positions = {}
        self.vehicle_speeds = {}

        self._thread = None
        self._running = False

    def start(self):
        """Launch the detection loop in a daemon background thread."""
        self._running = True
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread