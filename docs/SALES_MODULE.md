# 📊 Sales Module — Formulas & Logic

## Overview

The **Sales Module** puts the student in the role of **Demand Forecaster**. Each round, the player analyzes historical demand data, selects a forecasting method, enters a demand prediction, and makes strategic business decisions for the **next** round. The current round is resolved using the forecast and strategy that were already locked in before the round began.

**Source files:** `js/sales/SalesScreen.js`, `js/sales/SalesResultsScreen.js`, `js/shared/helpers.js`

---

## Round Flow

```
HomeScreen → SalesScreen → SalesResultsScreen → HomeScreen
```

1. **View Data** — Historical demand (last 3 rounds), market info, demand trend chart
2. **Choose Forecast Method** — Moving Average or Exponential Smoothing
3. **Enter Forecast** — Input demand prediction for Round T+1
4. **Make Strategic Decisions** — Select the strategy that becomes active on Round T+1
5. **Submit** — Save `nextDemandForecast` and `nextStrategicChoices`
6. **Round Summary** — Accuracy is measured against the active current-round forecast

---

## Formulas

### 1. Moving Average Forecast

Takes the average of the last 3 periods of actual demand.

```
F_(t+1) = average of the latest demand history
```

**Code:**
```javascript
function calculateMovingAverage(demandHistory) {
    const recentDemands = demandHistory.slice(-3).map(d => d.demand);
    const sum = recentDemands.reduce((a, b) => a + b, 0);
    return Math.round(sum / recentDemands.length);
}
```

**Example:**
```
Demand history: [1500, 1650, 1800]
MA forecast = (1500 + 1650 + 1800) / 3 = 1650
```

---

### 2. Exponential Smoothing Forecast

Applies weighted smoothing where recent data is weighted more heavily.

```
F_t = α × D_(t-1) + (1 - α) × F_(t-1)

Where:
  α = 0.3 (smoothing constant)
  D = actual demand
  F = forecast
```

**Code:**
```javascript
function calculateExponentialSmoothing(demandHistory, alpha = 0.3) {
    let forecast = demandHistory[0].demand;
    for (let i = 1; i < demandHistory.length; i++) {
        forecast = alpha * demandHistory[i].demand + (1 - alpha) * forecast;
    }
    return Math.round(forecast);
}
```

**Example:**
```
History: [1500, 1650, 1800], α = 0.3
Step 1: F₁ = 1500 (initial)
Step 2: F₂ = 0.3 × 1650 + 0.7 × 1500 = 495 + 1050 = 1545
Step 3: F₃ = 0.3 × 1800 + 0.7 × 1545 = 540 + 1081.5 = 1622
```

---

### 3. Actual Demand Generation

At round resolution, actual demand is generated from the historical market trend, market growth, demand variability, and the **current** active strategy. The forecast amount submitted this round becomes the locked forecast for the next round and is scored later; it does not directly set actual demand for the current round. The forecast method is an advisor/UI choice only.

```
D_actual = round(TrendForecast × (1 + MarketGrowthRate) × RandomFactor × StrategyDemandMultiplier)

Where:
  TrendForecast = linear trend from actual demand history
  MarketGrowthRate = 0.005
  RandomFactor = 1 ± effective variability
  Effective variability = max(0.05, 0.15 - investment reduction)
  StrategyDemandMultiplier = multiplier from the active strategy (1.00 standard, 1.08 basic, 1.15 premium)
```

**Code:**
```javascript
const demandScenario = resolveDemandScenario({
    classCode,
    demandScenarioSeed,
    round,
    expectedDemand,
    effectiveVariability,
    demandMultiplier
});
```

**Example:**
```
Trend forecast = 1800, market growth = 0.5%, variability = 0.15
Expected demand before random noise = 1809
Random factor range: 0.85 to 1.15
Base demand range before strategy = 1538 to 2080
```

In classroom games, the random factor is generated from the class code and round number so every team faces the same market scenario for the same shared inputs. Single-player and independent multiplayer sessions keep normal random demand noise.

---

### 4. Forecast Accuracy KPI

Measures how close the forecast was to actual demand. This is the primary KPI for the Sales module.

```
Accuracy = 1 - |D_actual - D_forecast| / D_actual

Result is clamped: max(0, Accuracy)
```

**Code:**
```javascript
function calculateForecastAccuracy(forecast, actualDemand) {
    const error = Math.abs(actualDemand - forecast);
    const accuracy = 1 - (error / actualDemand);
    return Math.max(0, accuracy);
}
```

**Example:**
```
Forecast = 1800, Actual = 1700
Error = |1700 - 1800| = 100
Accuracy = 1 - (100 / 1700) = 1 - 0.0588 = 0.9412 = 94.12%
```

---

### 5. Revenue Calculation

Revenue depends on actual demand and the pricing strategy selected.

```
  Base Price = ₺59
  Price Multiplier depends on pricing strategy

**Pricing Strategy Options:**

| Strategy | Price Multiplier | Demand Impact | Unit Price | Effect |
|----------|-----------------|---------------|------------|--------|
| Standard (No Strategy) | 1.00 | 0% | ₺59.00 | Standard price |
| Discount (Basic Strategy) | 0.90 | +8% | ₺53.10 | +8% demand boost, 10% discount |
| Premium (Premium Strategy) | 1.15 | +15% | ₺67.85 | +15% demand boost, 15% premium price |

**Example:**
```
Actual demand = 1700, Strategy = Premium
Unit Price = 59 × 1.15 = 67.85
Revenue = 1700 × 67.85 = ₺115,345
```

---

### 6. Strategic Decision Costs

The player makes a single overall Market Strategy decision for the next round. The cost of the selected strategy is paid upfront.

**Strategic Decision Options:**

| Strategy Option | Cost | Demand Impact | Price Multiplier | Other department impacts |
|-----------------|------|---------------|------------------|--------------------------|
| **No Strategy** | ₺0 | 0% | 1.00 | None |
| **Discount (Basic)** | ₺5,000 | +8% | 0.90 | +5% logistics efficiency, -1% production scrap |
| **Premium** | ₺15,000 | +15% | 1.15 | +10% logistics efficiency, -2% production scrap |

---

## Initial Configuration

```javascript
SALES_CONFIG = {
    initialDemandHistory: [
        { turn: -9, demand: 1100 },
        { turn: -8, demand: 1150 },
        { turn: -7, demand: 1220 },
        { turn: -6, demand: 1280 },
        { turn: -5, demand: 1350 },
        { turn: -4, demand: 1410 },
        { turn: -3, demand: 1490 },
        { turn: -2, demand: 1580 },
        { turn: -1, demand: 1680 },
        { turn:  0, demand: 1800 }
    ],
    demandVariability: 0.15,  // ±15% randomness
    smoothingAlpha: 0.3,      // Exponential smoothing constant (adjustable 0.1 to 1.0)
    basePrice: 59,            // ₺59 per unit
    marketGrowthRate: 0.005   // 0.5% market growth per round
}
```

---

## State Tracked

| Field | Description |
|-------|-------------|
| `demandHistory` | Array of past demand values (last 3 rounds used) |
| `forecastHistory` | Array of all forecasts with accuracy and revenue |
| `currentForecast` | Active forecast for the current round |
| `pendingForecast` | Forecast submitted for the next round |
| `currentDemandForecast` | Top-level current demand target used by Production/Logistics |
| `nextDemandForecast` | Top-level next-round forecast waiting for round advance |
| `actualDemand` | Generated actual demand for the round |
| `forecastAccuracy` | KPI: 0–1 accuracy value |
| `strategicDecisions` | Active strategy for the current round |
| `pendingStrategicDecisions` | Strategy submitted for the next round |
| `revenue` | Revenue for the current round |
| `totalRevenue` | Cumulative revenue across all rounds |

---

**Created by**: Label & Co. Supply Chain Simulation Team  
**Module**: Sales Forecasting
