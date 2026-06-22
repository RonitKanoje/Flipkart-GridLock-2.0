import threading
import time
import cv2
import numpy as np
from ultralytics import YOLO
from objectDetection.sort import Sort
import torch

if torch.cuda.is_available():
    print("CUDA Available")
    print("GPU:", torch.cuda.get_device_name(0))
else:
    print("CUDA not available. Using CPU.")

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
SLOW_SPEED_THRESHOLD = 15
CONGESTION_VEHICLE_THRESHOLD = 5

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
        self._running = True
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread.start()

    def stop(self):
        self._running = False

    def _update_status(self, vehicle_count: int, slow_vehicle_count: int):
        congested = slow_vehicle_count >= CONGESTION_VEHICLE_THRESHOLD
        with status_lock:
            traffic_status[self.camera_id] = {
                "vehicle_count": vehicle_count,
                "slow_vehicle_count": slow_vehicle_count,
                "status": "CONGESTED" if congested else "NORMAL",
                "officer_required": congested,
            }

    def _run(self):
        model = get_model()
        cap = cv2.VideoCapture(self.video_path)
        if not cap.isOpened():
            print(f"[{self.camera_id}] ERROR: could not open video {self.video_path}")
            return

        mask = cv2.imread(self.mask_path)
        if mask is None:
            print(f"[{self.camera_id}] ERROR: could not load mask {self.mask_path}")
            return

        success, first_img = cap.read()
        if not success:
            print(f"[{self.camera_id}] ERROR: could not read first frame of {self.video_path}")
            return
        
        cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
        mask_resized = cv2.resize(mask, (first_img.shape[1], first_img.shape[0]))

        fps = cap.get(cv2.CAP_PROP_FPS) or 20.0
        skip_frames = 3
        effective_fps = fps / skip_frames
        frame_counter = 0

        print(f"[{self.camera_id}] started - video={self.video_path} mask={self.mask_path}")

        while self._running:
            time.sleep(0.01)
            success, img = cap.read()

            if not success:
                cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                continue

            frame_counter += 1

            if frame_counter % skip_frames != 0:
                continue

            img_region = cv2.bitwise_and(img, mask_resized)

            try:
                results = model(img_region, stream=True, verbose=False)
            except (AttributeError, RuntimeError) as e:
                print(f"[{self.camera_id}] YOLO error (non-fatal): {str(e)[:80]}")
                self._update_status(0, 0)
                continue

            detections = np.empty((0, 5))
            vehicle_count = 0

            for res in results:
                for box in res.boxes:
                    x1, y1, x2, y2 = box.xyxy[0]
                    conf = float(box.conf[0])
                    cls = int(box.cls[0])
                    current_class = COCO_CLASS_NAMES[cls]

                    if current_class in VEHICLE_CLASSES and conf > CONFIDENCE_THRESHOLD:
                        vehicle_count += 1
                        current_array = np.array([int(x1), int(y1), int(x2), int(y2), conf])
                        detections = np.vstack((detections, current_array))

            results_tracker = self.tracker.update(detections)
            slow_vehicle_count = 0

            for result in results_tracker:
                x1, y1, x2, y2, track_id = result
                track_id = int(track_id)

                cx = int((x1 + x2) // 2)
                cy = int((y1 + y2) // 2)

                if track_id in self.vehicle_positions:
                    prev_cx, prev_cy = self.vehicle_positions[track_id]
                    distance = np.sqrt((cx - prev_cx) ** 2 + (cy - prev_cy) ** 2)
                    speed = distance * effective_fps
                    self.vehicle_speeds[track_id] = speed

                self.vehicle_positions[track_id] = (cx, cy)
                current_speed = self.vehicle_speeds.get(track_id, 0)
                
                if current_speed < SLOW_SPEED_THRESHOLD:
                    slow_vehicle_count += 1

            self._update_status(vehicle_count, slow_vehicle_count)

            if slow_vehicle_count >= CONGESTION_VEHICLE_THRESHOLD:
                print(f"[{self.camera_id}] TRAFFIC OFFICER REQUIRED | slow={slow_vehicle_count}")

        cap.release()
        print(f"[{self.camera_id}] stopped")