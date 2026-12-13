# TRAFFIC RIDER

First-person highway motorcycle game on an endless curving, rolling midnight highway: weave through AI traffic that brakes and signals lane changes, pop a wheelie boost, and chain near misses for combo points.

## Controls

| Key | Action |
| --- | --- |
| A / D or ← / → | Lean and steer |
| W / ↑ | Throttle |
| S / ↓ | Brake |
| Space / Shift | Wheelie boost (uses the boost meter) |
| P / Esc | Pause |
| M | Mute SFX |

## Scoring

- Distance points, doubled above 180 km/h
- +20 per overtake
- Near miss (passing a car with a very small gap above 100 km/h): +150 × combo, plus boost meter refill
- Traffic gets denser and changes lanes more often the farther you ride

Best score is saved in `localStorage` (`traffic_rider_best_score`) and shown on the Arcade Hub.
