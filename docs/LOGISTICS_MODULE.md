# 🚚 Logistics Module — Formulas & Logic

## Overview

The **Logistics Module** puts the student in the role of **Route Planner** solving a simplified Vehicle Routing Problem (VRP). Logistics always serves the **current** round's active customer demand. Sales and Production plans submitted during the same round are future-facing and do not change the current logistics map until the next round starts.

**Source files:** `js/logistics/LogisticsScreen.js`, `js/logistics/TurkeyMap.js`

---

## Module Flow

Logistics is the current-round execution module. The map reads `gameState.activeDemands`, which is generated when a forecast becomes active at the start of a round.

```
HomeScreen → LogisticsScreen → Submit Logistics Plan → HomeScreen
```

1. **Select Customers** — Click map markers or customer list to toggle selection
2. Deploy Fleet — Deploy vehicles from the garage (start with 1 Big Truck, 1 Small Truck; buy more if needed)
3. Select Customers & Speed — Route vehicles to selected customers, check route time limit (40-hour limit), adjust speed (40-100 km/h)
4. Analyze Costs — Real-time cost calculation based on truck base cost, distance per-km cost, and speed multiplier
5. Monitor Efficiency — KPI compares deployed fleet cost against the theoretical minimum cost

---

## Formulas

### 1. Route Distance Calculation

Uses Euclidean distance between consecutive customers, scaled by a km-per-unit factor.

```
Distance(A, B) = √[(x_B - x_A)² + (y_B - y_A)²] × KM_PER_UNIT

Where:
  KM_PER_UNIT = 10 (1 coordinate unit = 10 km)
```

**Total route distance:**
```
Total Distance = Σ Distance(Customer_i, Customer_(i+1))
                 for i = 1 to n-1
```

**Code:**
```javascript
const KM_PER_UNIT = 10;
const calculateDistance = (x1, y1, x2, y2) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return Math.sqrt(dx * dx + dy * dy) * KM_PER_UNIT;
};
```

**Example:**
```
M001 (10, 40) → M002 (25, 65)
dx = 25 - 10 = 15
dy = 65 - 40 = 25
Distance = √(225 + 625) × 10 = √850 × 10 = 29.15 × 10 = 291.5 km
```

---

### 2. Transportation Cost

A linear cost model combining a fixed base cost with a per-kilometer variable cost.

```
Transportation Cost = Sum of (Base Cost + (Distance × Cost per km × Speed Factor)) for all deployed trucks

Where:
  Small Truck: Base Cost = ₺1,000, Cost per km = ₺2.50, Capacity = 500 units, Max Stops = 4
  Big Truck:   Base Cost = ₺2,500, Cost per km = ₺5.00, Capacity = 1,100 units, Max Stops = 8
  Speed Factor = 1 + (Speed - 70) * 0.01  (where Speed is between 40 and 100 km/h)
```

**Code:**
```javascript
const speedFactor = 1 + (speed - 70) * 0.01;
const cost = specs.baseCost + (distance * specs.costPerKm * speedFactor);
```

**Example:**
```
Deploy 1 Small Truck for 300 km route at 80 km/h:
Speed Factor = 1 + (80 - 70) * 0.01 = 1.10
Route Cost = 1,000 + (300 × 2.50 × 1.10) = 1,000 + 825 = ₺1,825
```

---

### 3. Travel Time Estimation

Calculated from total distance and the player-set vehicle speed.

```
Travel Time (hours) = Total Distance / Vehicle Speed

Display format:
  Hours = floor(Total Time)
  Minutes = round((Total Time - Hours) × 60)
```

**Code:**
```javascript
const totalTimeHours = vehicleSpeed > 0 ? totalDistance / vehicleSpeed : 0;
const hours = Math.floor(totalTimeHours);
const minutes = Math.round((totalTimeHours - hours) * 60);
```

**Example:**
```
Distance = 752.5 km, Speed = 70 km/h
Time = 752.5 / 70 = 10.75 hours = 10h 45m
```

---

### 4. Vehicle Capacity Utilization

Measures whether the vehicle can carry all selected customer demands.

```
Capacity Ratio = Total Demand / Vehicle Capacity
Capacity Utilization = min(1.0, Capacity Ratio)

Exceeds Capacity = (Capacity Ratio > 1.0)
```

**Visual indicators:**
- 🟢 Green (≥80%): Good utilization
- 🟡 Yellow (<80%): Underutilized
- 🔴 Red (>100%): Capacity exceeded

**Code:**
```javascript
const totalDemand = selectedCustomers.reduce((sum, c) => sum + c.demand, 0);
const capacityRatio = totalDemand / vehicleCapacity;
const exceedsCapacity = capacityRatio > 1;
```

**Example:**
```
Selected: M001 (600) + M002 (350) + M003 (420) = 1,370 units
Vehicle capacity = 1200
Ratio = 1370 / 1200 = 1.142 → Red (14.2% over)
```

---

### 5. Logistics Efficiency KPI

The primary performance metric. Compares the total cost of the deployed fleet against a theoretical minimum baseline cost of shipping.

```
Theoretical Minimum Cost = (Total Units Delivered / 2,000) × ₺15,000
Logistics Efficiency = min(1.0, Theoretical Minimum Cost / Deployed Fleet Cost)
```

The theoretical minimum cost assumes an ideal routing optimization rate of ₺7.50 per delivered unit.

**Code:**
```javascript
const theoreticalMinCost = (totalUnitsDelivered / 2000) * 15000;
const efficiency = totalFleetCost > 0 ? Math.min(1, theoreticalMinCost / totalFleetCost) : null;
```

**Efficiency interpretation:**

| Score | Meaning |
|-------|---------|
| 🟢 ≥90% | Excellent route planning |
| 🟡 70–89% | Good, room for improvement |
| 🔴 <70% | Suboptimal route — try reordering or using better trucks |

**Example:**
```
Total Delivered = 1,200 units, Deployed Fleet Cost = ₺10,500
Theoretical Minimum Cost = (1,200 / 2,000) × 15,000 = ₺9,000
Efficiency = 9,000 / 10,500 = 0.857 = 85.7%
```

---

## Customer Data

Fixed customer locations (20 major Turkish cities) with dynamic round-by-round demands generated based on the Sales forecast:
- **Major Hubs:** Istanbul, Ankara, Izmir, Antalya, Bursa, Adana, Konya, Gaziantep, Kayseri, Samsun, Trabzon, Erzurum, Van, Diyarbakir, Urfa, Mersin, Malatya, Eskisehir, Denizli, Maras.
- Each round, a subset of 12 to 17 cities has active customer demands summing to the active forecast.
- **Depot Location:** Company Base is located at grid coordinates `x: 11, y: 12`.

---

## Map Visualization

The `TurkeyMap` component renders an interactive SVG:

| Element | Visual | Interaction |
|---------|--------|-------------|
| **Customer markers** | Circles (gray/green/purple) | Click to select/deselect |
| **Route lines** | Purple arrows between customers | Auto-drawn in selection order |
| **Route numbers** | Numbers above markers | Show visit sequence |
| **Roads** | Dashed gray lines | Background context only |
| **Route statistics** | Distance & time display | Updates in real-time |

**Marker colors:**
- ⚫ Gray: Not selected
- 🟢 Green: Selected (not yet in route)
- 🟣 Purple: Selected and in route (numbered)

---

## Deployed Fleet Parameters

| Truck Type | Capacity | Max Stops | Base Cost | Cost per Km | Purchase Cost |
|------------|----------|-----------|-----------|-------------|---------------|
| **Small Truck** | 500 units | 4 stops | ₺1,000 | ₺2.50 | ₺8,000 |
| **Big Truck** | 1,100 units | 8 stops | ₺2,500 | ₺5.00 | ₺18,000 |

- **Time Constraint:** Each route must be completed within **40 hours** (estimated as `distance / speed`). Speed can be set from 40 to 100 km/h. High speed increases transit cost via the speed factor.
- **Depot Legs:** Deployed routes are round trips, starting and ending at the company base (depot).

---

## Worked Example

### Scenario: Visit M001, M002, M003

**Step 1: Total demand**
```
600 + 350 + 420 = 1,370 units
```

**Step 2: Route distance**
```
M001→M002: √[(25-10)² + (65-40)²] × 10 = √850 × 10 = 291.5 km
M002→M003: √[(55-25)² + (30-65)²] × 10 = √2125 × 10 = 461.0 km
Total: 752.5 km
```

**Step 3: Transportation cost**
```
$5,000 + (752.5 × $25) = $23,812.50
```

**Step 4: Travel time (at 70 km/h)**
```
752.5 / 70 = 10h 45m
```

**Step 5: Efficiency KPI**
```
Minimum cost = $5,000 + (752.5 × 0.7 × $25) = $18,168.75
Efficiency = $18,168.75 / $23,812.50 = 76.3%
```

---

## Key Concepts

### Vehicle Routing Problem (VRP)
The optimization problem of finding the most efficient set of routes to serve all customers. In this module, it's simplified to a single-vehicle Traveling Salesman Problem (TSP) variant.

- **Objective:** Minimize total transportation cost
- **Constraints:** Vehicle capacity must cover total demand
- **Decision:** Which customers to visit and in what order

### Route Optimization Tips
1. Visit geographically close customers consecutively
2. Avoid long diagonal crossings
3. Plan routes in a clockwise or counterclockwise sweep
4. Check capacity utilization — don't exceed vehicle capacity

---

**Created by**: Label & Co. Supply Chain Simulation Team  
**Module**: Logistics (VRP)
