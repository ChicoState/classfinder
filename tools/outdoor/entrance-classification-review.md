# Entrance classification review

Source: [Chico State campus map](https://map.concept3d.com/?id=1193), captured 2026-11-30 in `accessible-entrances.json`. 49 powered / 45 non-powered marker coordinates. Marker IDs append the one-based coordinate index to the location record ID.

Fourteen reviewed physical doorways (28 stored undirected edges) are classified in `door-classifications.json`. The other 80 markers remain unresolved or outside represented buildings. No unmarked doorway is assumed manual. Offsets reflect schematic registration; these are map matches, not surveyed entrance positions. Powered does not prove a push button, availability, or whole-route accessibility.

Matched doorway nodes were compared with the aligned floor-1 graph and their entrance approaches in a temporary labeled overlay. Close competing doors (including O’Connell, Acker lobby and Holt southwest) are deliberately unresolved. No geometry or accessibility flags were changed.

## Accepted matches

| Marker    | Kind         | Doorway                           | Offset (feet) |
| --------- | ------------ | --------------------------------- | ------------- |
| 363163-12 | door-manual  | plumas-1-exit-east-ao             | 26.33         |
| 363163-16 | door-manual  | trinity-1-exit-east-ao            | 15.52         |
| 363163-22 | door-manual  | butte-1-exit-north-east-ao        | 11.14         |
| 363163-33 | door-manual  | modoc-1-exit-north-wheelchair     | 18.97         |
| 363163-34 | door-manual  | modoc-1-exit-southeast-wheelchair | 14.19         |
| 363163-36 | door-manual  | ayres-1-entrance-studio-120B      | 3.78          |
| 363322-21 | door-powered | trinity-1-exit-south-ao           | 11            |
| 363322-22 | door-powered | glenn-1-entrance-south            | 17.88         |
| 363322-27 | door-powered | ayres-1-entrance-southeast        | 8.8           |
| 363322-29 | door-powered | holt-1-exit-north-ao              | 14.46         |
| 363322-31 | door-powered | modoc-1-exit-southwest-ao         | 8.11          |
| 363322-36 | door-powered | tehama-1-exit-north-ao            | 23.33         |
| 363322-42 | door-powered | yolo-1-exit-north-ao              | 15.99         |
| 363322-43 | door-powered | yolo-1-exit-south-ao              | 14.17         |

## Unresolved markers

Candidates are diagnostic only and do not authorize classification. Distant candidates may belong to entirely different buildings.

| Marker    | Nearest candidate                       | Offset (feet) | Reason                                                                   |
| --------- | --------------------------------------- | ------------- | ------------------------------------------------------------------------ |
| 363163-1  | acker-1-room-156                        | 1261.3        | No close represented doorway; retain unknown                             |
| 363163-2  | acker-1-room-156                        | 1026.2        | No close represented doorway; retain unknown                             |
| 363163-3  | acker-1-room-156                        | 862.5         | No close represented doorway; retain unknown                             |
| 363163-4  | acker-1-room-151                        | 133.0         | No close represented doorway; retain unknown                             |
| 363163-5  | acker-1-room-156                        | 515.3         | No close represented doorway; retain unknown                             |
| 363163-6  | acker-1-room-156                        | 486.4         | No close represented doorway; retain unknown                             |
| 363163-7  | acker-1-exit-gym-west-north-1           | 481.8         | No close represented doorway; retain unknown                             |
| 363163-8  | acker-1-exit-southeast-ao               | 69.0          | No close represented doorway; retain unknown                             |
| 363163-9  | yolo-1-exit-east-wing-north             | 95.2          | No close represented doorway; retain unknown                             |
| 363163-10 | acker-1-exit-annex-south                | 63.0          | No close represented doorway; retain unknown                             |
| 363163-11 | plumas-1-exit-west                      | 65.0          | No close represented doorway; retain unknown                             |
| 363163-13 | lang-1-exit-119-west                    | 67.2          | No close represented doorway; retain unknown                             |
| 363163-14 | lang-1-exit-118-west                    | 39.2          | Adjacent doors, gate/approach, or uncertain façade match; retain unknown |
| 363163-15 | lang-1-fence-gate-west                  | 24.4          | Adjacent doors, gate/approach, or uncertain façade match; retain unknown |
| 363163-17 | trinity-1-northwest-stair-exit-approach | 27.1          | Adjacent doors, gate/approach, or uncertain façade match; retain unknown |
| 363163-18 | glenn-1-entrance-east                   | 14.6          | Adjacent doors, gate/approach, or uncertain façade match; retain unknown |
| 363163-19 | glenn-1-unnumbered-northwest-door       | 7.7           | Adjacent doors, gate/approach, or uncertain façade match; retain unknown |
| 363163-20 | glenn-1-entrance-106B-west              | 42.0          | Adjacent doors, gate/approach, or uncertain façade match; retain unknown |
| 363163-21 | glenn-1-unnumbered-northwest-door       | 140.5         | No close represented doorway; retain unknown                             |
| 363163-23 | tehama-1-exit-west-south                | 50.6          | No close represented doorway; retain unknown                             |
| 363163-24 | tehama-1-exit-west-north                | 43.8          | Adjacent doors, gate/approach, or uncertain façade match; retain unknown |
| 363163-25 | butte-1-room-101-exterior-door          | 197.1         | No close represented doorway; retain unknown                             |
| 363163-26 | tehama-1-exit-west-north                | 216.4         | No close represented doorway; retain unknown                             |
| 363163-27 | tehama-1-exit-west-north                | 109.3         | No close represented doorway; retain unknown                             |
| 363163-28 | tehama-1-exit-west-north                | 250.1         | No close represented doorway; retain unknown                             |
| 363163-29 | butte-1-room-101-exterior-door          | 353.6         | No close represented doorway; retain unknown                             |
| 363163-30 | butte-1-room-101-exterior-door          | 448.9         | No close represented doorway; retain unknown                             |
| 363163-31 | holt-3-suite-301-exit-bend              | 99.6          | No close represented doorway; retain unknown                             |
| 363163-32 | holt-1-exit-west-south                  | 54.0          | No close represented doorway; retain unknown                             |
| 363163-35 | ayres-1-entrance-studio-120B            | 58.9          | No close represented doorway; retain unknown                             |
| 363163-37 | ayres-1-room-121-exterior               | 731.2         | No close represented doorway; retain unknown                             |
| 363163-38 | ayres-1-entrance-northwest              | 792.2         | No close represented doorway; retain unknown                             |
| 363163-39 | ayres-1-entrance-northwest              | 730.0         | No close represented doorway; retain unknown                             |
| 363163-40 | ayres-1-room-121-exterior               | 737.7         | No close represented doorway; retain unknown                             |
| 363163-41 | ayres-1-room-130-east                   | 166.6         | No close represented doorway; retain unknown                             |
| 363163-42 | ayres-1-entrance-northwest              | 148.1         | No close represented doorway; retain unknown                             |
| 363163-43 | trinity-1-exit-east-ao                  | 353.6         | No close represented doorway; retain unknown                             |
| 363163-44 | trinity-1-exit-east-ao                  | 770.1         | No close represented doorway; retain unknown                             |
| 363163-45 | trinity-1-exit-east-ao                  | 799.6         | No close represented doorway; retain unknown                             |
| 363322-1  | ayres-1-entrance-northwest              | 514.5         | No close represented doorway; retain unknown                             |
| 363322-2  | ayres-1-entrance-northwest              | 467.1         | No close represented doorway; retain unknown                             |
| 363322-3  | ayres-1-entrance-northwest              | 350.2         | No close represented doorway; retain unknown                             |
| 363322-4  | trinity-1-exit-east-ao                  | 357.6         | No close represented doorway; retain unknown                             |
| 363322-5  | trinity-1-exit-east-ao                  | 403.2         | No close represented doorway; retain unknown                             |
| 363322-6  | trinity-1-exit-east-ao                  | 253.3         | No close represented doorway; retain unknown                             |
| 363322-7  | trinity-1-exit-south-ao                 | 283.0         | No close represented doorway; retain unknown                             |
| 363322-8  | trinity-1-exit-south-ao                 | 558.4         | No close represented doorway; retain unknown                             |
| 363322-9  | lang-1-fence-gate-east                  | 410.6         | No close represented doorway; retain unknown                             |
| 363322-10 | lang-1-fence-gate-east                  | 350.6         | No close represented doorway; retain unknown                             |
| 363322-11 | lang-1-fence-gate-east                  | 414.9         | No close represented doorway; retain unknown                             |
| 363322-12 | lang-1-exit-118-west                    | 353.2         | No close represented doorway; retain unknown                             |
| 363322-13 | ocon-1-exit-lower-ao                    | 27.7          | Adjacent doors, gate/approach, or uncertain façade match; retain unknown |
| 363322-14 | ocon-1-exit-upper-secondary             | 24.1          | Adjacent doors, gate/approach, or uncertain façade match; retain unknown |
| 363322-15 | trinity-1-exit-south-ao                 | 283.5         | No close represented doorway; retain unknown                             |
| 363322-16 | glenn-1-entrance-south                  | 245.3         | No close represented doorway; retain unknown                             |
| 363322-17 | trinity-1-exit-south-ao                 | 218.0         | No close represented doorway; retain unknown                             |
| 363322-18 | trinity-1-exit-south-ao                 | 227.8         | No close represented doorway; retain unknown                             |
| 363322-19 | trinity-1-exit-south-ao                 | 182.1         | No close represented doorway; retain unknown                             |
| 363322-20 | trinity-1-exit-south-ao                 | 106.3         | No close represented doorway; retain unknown                             |
| 363322-23 | glenn-1-entrance-north                  | 129.1         | No close represented doorway; retain unknown                             |
| 363322-24 | trinity-1-northwest-stair-exit-approach | 140.2         | No close represented doorway; retain unknown                             |
| 363322-25 | ayres-1-entrance-southeast              | 183.5         | No close represented doorway; retain unknown                             |
| 363322-26 | trinity-1-northwest-stair-exit-approach | 288.9         | No close represented doorway; retain unknown                             |
| 363322-28 | ayres-1-entrance-studio-south           | 104.0         | No close represented doorway; retain unknown                             |
| 363322-30 | holt-1-exit-south-west                  | 9.9           | Adjacent doors, gate/approach, or uncertain façade match; retain unknown |
| 363322-32 | modoc-1-gate-yard-north                 | 152.0         | No close represented doorway; retain unknown                             |
| 363322-33 | modoc-1-gate-yard-north                 | 560.0         | No close represented doorway; retain unknown                             |
| 363322-34 | butte-1-exit-south-ao                   | 37.3          | Adjacent doors, gate/approach, or uncertain façade match; retain unknown |
| 363322-35 | plumas-1-exit-east-ao                   | 87.8          | No close represented doorway; retain unknown                             |
| 363322-37 | tehama-1-exit-west-south                | 145.6         | No close represented doorway; retain unknown                             |
| 363322-38 | tehama-1-exit-west-north                | 128.6         | No close represented doorway; retain unknown                             |
| 363322-39 | tehama-1-exit-west-north                | 159.3         | No close represented doorway; retain unknown                             |
| 363322-40 | acker-1-exit-lobby-south-1              | 8.3           | Adjacent doors, gate/approach, or uncertain façade match; retain unknown |
| 363322-41 | acker-1-room-152                        | 241.1         | No close represented doorway; retain unknown                             |
| 363322-44 | ocon-1-exit-upper-ao                    | 222.8         | No close represented doorway; retain unknown                             |
| 363322-45 | ocon-1-exit-upper-ao                    | 215.8         | No close represented doorway; retain unknown                             |
| 363322-46 | glenn-1-entrance-south                  | 212.4         | No close represented doorway; retain unknown                             |
| 363322-47 | ayres-1-entrance-studio-south           | 96.5          | No close represented doorway; retain unknown                             |
| 363322-48 | ayres-1-room-121-exterior               | 285.0         | No close represented doorway; retain unknown                             |
| 363322-49 | ayres-1-entrance-studio-south           | 209.2         | No close represented doorway; retain unknown                             |
