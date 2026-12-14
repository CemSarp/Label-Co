# 🛒 Purchasing Module — Formulas & Logic

## Overview

The **Purchasing Module** puts the student in the role of **Procurement Manager**. Each round, the player orders raw materials for Production's saved next-round goal, balancing price, holding cost, warehouse capacity, and supplier lead time. Orders enter a pending pipeline and arrive at the start of their scheduled future round.

**Source files:** `js/purchasing/PurchasingScreen.js`, `js/purchasing/PurchasingResultsScreen.js`

---

## Round Flow

```
HomeScreen → PurchasingScreen → PurchasingResultsScreen → HomeScreen
```

1. **View System Data** — Production's saved material target, EOQ reference, current inventory, pending arrivals
2. **Select Suppliers** — Choose supplier for boxes and labels (may differ)
3. **Enter Quantities** — Specify order quantity for each material
4. **Review Costs** — Auto-calculated cost preview with same-supplier discount
5. **Submit** — Crisis check (10%), orders enter `pendingOrders`
6. **Round Summary** — Order summary, target-round coverage, financial breakdown

---

## Formulas

### 1. Dynamic Material Requirement

Material need is deterministic and comes from the next production goal saved by the **Production** module.

```
Requirement(round) = gameState.productionMRP.mpsQuantity
Target round = gameState.productionMRP.targetTurn
```

**Workflow:**
1. **Sales** submits the forecast that becomes active next round.
2. **Production** saves the next-round production goal and MRP.
3. **Purchasing** orders boxes and labels so they arrive by `productionMRP.targetTurn`.

The old hidden `1.1` purchasing buffer is removed. Purchasing now uses the explicit production target and lead-time coverage preview.

---

### 2. Economic Order Quantity (EOQ)

A reference value shown to help the player decide order quantities. Not enforced — purely informational.

```
EOQ = √((2 × Demand × Ordering Cost) / Holding Cost)

Where:
  Demand = Production's saved material requirement
  Ordering Cost = ₺1,000 (fixed per order)
  Holding Cost = ₺1.00 per box or ₺0.80 per label per round
```

**Code:**
```javascript
calculateEOQ: (demand, holdingCost) => {
    return Math.round(Math.sqrt((2 * demand * 1000) / holdingCost));
}
```

**Example:**
```
Demand = 1200
EOQ = √((2 × 1200 × 100) / 2) = √120,000 = 346 units
```

---

### 3. Order Cost Calculation

Order Cost = (Quantity × Unit Price × (1 - Bulk Discount)) + Ordering Cost

Where:
  Ordering Cost = ₺1,000 (per material ordered)
  Bulk Discount = Discount rate from supplier discount tiers (if quantity threshold reached)
```

**Total cost before discount:**
```
Raw Total = Box Order Cost + Label Order Cost
```

**Same-supplier discount:**
```
If both materials ordered from the SAME supplier AND both quantities > 0:
  Discount = Raw Total × 10%
  Final Cost = Raw Total - Discount
Else:
  Final Cost = Raw Total
```

**Code:**
```javascript
const calculateOrderCost = (order, material) => {
    const qty = parseInt(order.quantity) || 0;
    if (qty <= 0) return 0;
    const supplier = getSupplier(order.supplierId);
    if (!supplier) return 0;
    return (qty * supplier.prices[material]) + PURCHASING_CONFIG.orderingCost;
};

// Discount logic
const sameSupplier = boxOrder.supplierId && labelOrder.supplierId 
    && boxOrder.supplierId === labelOrder.supplierId;
const bothOrdered = boxQty > 0 && labelQty > 0;
const discount = (sameSupplier && bothOrdered) ? rawTotalCost * 0.10 : 0;
const finalTotalCost = rawTotalCost - discount;
```

**Example:**
```
Box order: 1500 from Beta Materials (₺9/unit base, 5% bulk discount)  
   -> (1500 × 9 × 0.95) + 1000 = 12,825 + 1000 = ₺13,825
Label order: 1500 from Beta Materials (₺4.50/unit base, 5% bulk discount) 
   -> (1500 × 4.50 × 0.95) + 1000 = 6,412.50 + 1000 = ₺7,412.50
Raw Total = ₺21,237.50
Same supplier discount (10% because both from Beta) = ₺2,123.75
Final Cost = ₺19,113.75
```

---

### 4. Supplier Lead Times & Pending Orders

Unlike early versions of the game, suppliers no longer deliver instantly and reliability/rng failure has been removed. Instead, suppliers have a guaranteed **Lead Time** (1 to 3 rounds).

```
Arrival Round = Current Round + Supplier.LeadTime
```

**Workflow:**
1. Orders are submitted and placed into the `pendingOrders` queue.
2. At the start of a round, the system checks all pending orders.
3. Any order where `Arrival Round <= Current Round` is delivered perfectly to the warehouse.
4. Any order with `Arrival Round > Current Round` remains in transit.

**Example:**
Ordering from Delta Traders (Lead Time: 3) on Round 1 means the items will arrive on Round 4 (1 + 3). If the saved production target is Round 2, that order will not help the target and is treated as future pipeline stock.

---

### 5. Warehouse Capacity & Holding Costs

Inventory that isn't consumed by production immediately must be stored in the warehouse. Storing items incurs a Holding Cost per unit per round.

**Formulas:**
```
Total Inventory = Ending Boxes + Ending Labels
Holding Cost = Total Inventory × Holding Cost Rate
Over Capacity = max(0, Total Inventory - Warehouse Capacity)
Overflow Penalty = Over Capacity × ₺5 (Penalty Rate)
Total Storage Cost = Holding Cost + Overflow Penalty
```

**Warehouse Upgrades:**
Players can permanently increase their warehouse capacity and lower their holding cost rate by investing in upgrades.

| Upgrade Type | Cost | Capacity Boost | Holding Cost Reduction | Construction Time |
|--------------|------|----------------|----------------|-------------------|
| Normal Upgrade | ₺2,500 | +20% | -5% | 2 Turns |
| Large Upgrade | ₺6,000 | +40% | -10% | 4 Turns |

- Construction starts immediately and costs are paid upfront.
- Only **one** upgrade can be constructed at a time.
- The capacity and cost reduction effects apply *only after* the construction time has finished. Upgrades persist for the rest of the game.

---

### 6. Inventory Update

After orders are processed, inventory is updated based on effective received quantity and material requirement.

```
Available by Target = Current Stock + Pending Orders Arriving by Target + New Orders Arriving by Target
Ending Target Inventory = max(0, Available by Target - Requirement)
Shortage = max(0, Requirement - Available by Target)
```

## Supplier Data

| Supplier | Box Price | Label Price | Lead Time | Bulk Discount Tiers |
|----------|-----------|-------------|-----------|---------------------|
| **Alpha Supplies** | ₺11.00 | ₺5.50 | 1 round | None |
| **Beta Materials** | ₺9.00 | ₺4.50 | 2 rounds | 5% off at 1500+ units, 10% off at 3000+ units |
| **Delta Traders** | ₺7.00 | ₺3.50 | 3 rounds | 15% off at 4000+ units |

**Trade-off:** Cheaper prices mean you have to wait longer. Alpha is fast for boxes but expensive, while Beta is fast for labels but expensive. Players must mix and match and plan multiple rounds ahead.

---

## Crisis Scenarios

**Probability:** 10% chance per round (independent of production crises)

| # | Crisis Name | Effect | Game Impact |
|---|-------------|--------|-------------|
| 1 | **Supplier Strike** | +50% material prices | `finalTotalCost × 1.5` |
| 2 | **Logistics Delay** | Expedited shipping required | `finalTotalCost + ₺500` flat charge |
| 3 | **Quality Control Failure** | 20% of materials rejected | `effectiveQty × 0.8` |

Crisis effects are applied **after** the player submits but **before** reliability checks (except for quantity-reducing crises, which override reliability).

---

## Budget & Financials

```
Initial Budget: ₺10,000 (Does not reset every round)
Total Round Cost = Total Order Cost + Holding Cost (+ Penalties + Warehouse Construction)
End Round Budget = Previous Budget - Total Round Cost
```

If a player runs out of money, they can no longer make large material orders. They must wait for revenue from sales to replenish the system (via the multiplayer feedback loop) or rely on existing inventory.

---

## Initial Configuration

```javascript
PURCHASING_CONFIG = {
    orderingCost: 1000,             // ₺1000 fixed cost per order
    holdingCostBox: 1.00,          // ₺1.00 per box per round
    holdingCostLabel: 0.80,        // ₺0.80 per label per round
    overflowPenaltyPerUnit: 5      // ₺5 extra per unit over capacity
}
```

**Starting State:**
- Warehouse Capacity: 4000 units
- Boxes: 2000 units
- Labels: 2000 units

---

**Created by**: Label & Co. Supply Chain Simulation Team  
**Module**: Purchasing Management
