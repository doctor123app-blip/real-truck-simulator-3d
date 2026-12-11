# External 3D Vehicle Models (`.glb` / `.gltf`)

Place your photorealistic 3D vehicle models inside this folder (`/public/models/`).
The game automatically detects `.glb` (recommended) or `.gltf` files on startup, normalizes their scale and ground contact, rigs wheels and lights, and uses built-in procedural fallback models for any file that is not present yet.

## Core Required Vehicle Files

| Vehicle | Primary Filename (`.glb`) | Alternative (`.gltf`) | Real-World Scale Target |
| --- | --- | --- | --- |
| **Volvo FH16 500 Tractor** | `volvo-fh16-500.glb` | `volvo-fh16-500.gltf` | `6.85m` length |
| **Mercedes-Benz S-Class** | `mercedes-s-class.glb` | `mercedes-s-class.gltf` | `5.24m` length |
| **BMW 7 Series** | `bmw-7-series.glb` | `bmw-7-series.gltf` | `5.34m` length |
| **Audi A8** | `audi-a8.glb` | `audi-a8.gltf` | `5.20m` length |
| **Range Rover Autobiography** | `range-rover-autobiography.glb` | `range-rover-autobiography.gltf` | `5.10m` length |

## Optional Extra Fleet Files

| Vehicle | Primary Filename (`.glb`) | Alternative (`.gltf`) | Real-World Scale Target |
| --- | --- | --- | --- |
| **Volvo 12m Semi-Trailer** | `volvo-trailer.glb` | `volvo-trailer.gltf` | `10.90m` length |
| **Porsche Cayenne** | `porsche-cayenne.glb` | `porsche-cayenne.gltf` | `4.94m` length |
| **Toyota Land Cruiser** | `toyota-land-cruiser.glb` | `toyota-land-cruiser.gltf` | `5.02m` length |
| **Luxury Highway Coach** | `luxury-coach.glb` | `luxury-coach.gltf` | `10.80m` length |
| **Commercial Delivery Van** | `delivery-van.glb` | `delivery-van.gltf` | `5.85m` length |
| **Heavy Freight Truck** | `heavy-truck.glb` | `heavy-truck.gltf` | `8.10m` length |

## Android Optimization & Export Tips

- **Format**: Binary `.glb` with **Draco mesh compression** (supported automatically by the loader).
- **Polygon Budget**: Aim for **15,000–30,000 triangles** per luxury traffic car and **40,000–65,000 triangles** for the player Volvo FH16 500 for smooth Android frame rates.
- **Textures**: Keep textures at **1024×1024** (traffic) or **2048×2048** (Volvo FH16) in WebP/JPEG/PNG; anisotropy is capped automatically for mobile GPUs.
- **Orientation**: Standard glTF 2.0 (`+Z` forward, `+Y` up) is auto-rotated to match the simulator's driving axis and grounded cleanly at `y = 0`.
- **Automatic Wheel & Light Rigging**:
  - Name wheel meshes/groups with `wheel`, `tire`, `tyre`, or `rim` (e.g., `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`) — the loader automatically centers each wheel's axle pivot for smooth rolling and front steering.
  - Optional dynamic light/paint materials are auto-detected by name: `headlight`/`drl`, `brake`/`taillight`, `reverse`, `indicator_l`/`indicator_r`, and `carpaint`/`body_paint`.
