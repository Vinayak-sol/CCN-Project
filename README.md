# Routing Path Simulator

**Course:** ITEC 300 – Computer Communications and Networking  
**Project Type:** University Group Project & Interactive Educational Tool  
**Technologies:** HTML5, CSS3, Vanilla JavaScript (ES6+), Scalable Vector Graphics (SVG)  
**Dependencies:** None (Runs 100% locally in any modern web browser)

---

## 1. Project Overview & Educational Objective

The **Routing Path Simulator** is a complete, interactive, web-based educational dashboard designed to help undergraduate Information Technology and Computer Science students understand fundamental Layer 3 networking concepts.

The simulator models an enterprise multi-router internetwork, demonstrating:
- How IP packets traverse multiple autonomous routers between disparate subnets.
- How routers compute shortest paths using **Dijkstra's Shortest Path First (SPF)** algorithm.
- How each router consults its **Forwarding Information Base (FIB) / Routing Table** and enforces hop-by-hop next-hop forwarding.
- How network topology changes (link cuts / interface shutdowns) trigger **dynamic convergence**, rerouting traffic over redundant alternative paths.
- How complete network partitions generate **ICMP Destination Unreachable** notifications.

---

## 2. Network Topology & IP Addressing Scheme

The simulated network topology consists of **three core routers (R1, R2, R3)** interconnecting two end-user Local Area Networks (LANs). Point-to-point router interconnections utilize `/30` subnets (RFC 3021 standard practice), while end-user LANs utilize standard `/24` subnets.

```
 [PC-A: Source Host]
 (192.168.1.10/24)
        │ (Gi0/0: 192.168.1.1)
    ┌───┴───┐
    │  R1   ├───────────────────────────────┐
    └───┬───┘ (Gi0/1: 10.1.3.1)             │ (Gi0/1: 10.1.3.2)
        │ (Gi0/2: 10.1.2.1)                 │   [Primary Path: Link R1-R3]
        │                                   │   (Subnet 10.1.3.0/30, Cost: 10)
        │ [Alt Link R1-R2]                  │
        │ (Subnet 10.1.2.0/30, Cost: 10)    │
        ▼                                   ▼
    ┌───────┐                         ┌───┴───┐
    │  R2   ├────────────────────────►│  R3   │
    └───────┘ (Gi0/2: 10.2.3.1)       └───┬───┘ (Gi0/0: 192.168.3.1)
      (Gi0/1: 10.1.2.2)                   │
         [Alt Link R2-R3]                 │
         (Subnet 10.2.3.0/30, Cost: 10)   ▼
                                   [PC-B: Destination Host]
                                   (192.168.3.50/24)
```

### IP Addressing Table

| Device / Link | Interface | IP Address | Subnet Mask | Default Gateway | Description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **PC-A (Source)** | `eth0` | `192.168.1.10` | `255.255.255.0` (/24) | `192.168.1.1` | Source Workstation on LAN A |
| **Router R1** | `Gi0/0` | `192.168.1.1` | `255.255.255.0` (/24) | — | Default Gateway for LAN A |
| **Router R1** | `Gi0/1` | `10.1.3.1` | `255.255.255.252` (/30) | — | WAN Link to R3 (Primary Path) |
| **Router R1** | `Gi0/2` | `10.1.2.1` | `255.255.255.252` (/30) | — | WAN Link to R2 (Alternative Path) |
| **Router R2** | `Gi0/1` | `10.1.2.2` | `255.255.255.252` (/30) | — | WAN Link to R1 |
| **Router R2** | `Gi0/2` | `10.2.3.1` | `255.255.255.252` (/30) | — | WAN Link to R3 |
| **Router R3** | `Gi0/1` | `10.1.3.2` | `255.255.255.252` (/30) | — | WAN Link to R1 (Primary Path) |
| **Router R3** | `Gi0/2` | `10.2.3.2` | `255.255.255.252` (/30) | — | WAN Link to R2 (Alternative Path) |
| **Router R3** | `Gi0/0` | `192.168.3.1` | `255.255.255.0` (/24) | — | Default Gateway for LAN B |
| **PC-B (Dest)** | `eth0` | `192.168.3.50` | `255.255.255.0` (/24) | `192.168.3.1` | Destination Host on LAN B |

---

## 3. Key Application Features

1. **Interactive SVG Network Topology:**
   - Real-time visual rendering of router nodes, host stations, interfaces, and point-to-point connections.
   - Dynamic path highlighting: The optimal route lights up with an animated green dashed signal.
   - Failed links turn red and display explicit failure indicators (`× Link DOWN`).
   - Clickable router nodes and link tags for rapid inspection and interactive failure injection.

2. **Dijkstra's Shortest Path Algorithm (SPF):**
   - Uncompromised graph algorithm implementation operating on an adjacency graph with configurable link metrics.
   - Recalculates paths immediately whenever link states change or link metrics are adjusted.

3. **Packet Transmission Animation & Hop Inspection:**
   - **Continuous Mode ("Send Packet"):** Animates the packet smoothly along the calculated path.
   - **Step-by-Step Mode ("Step Hop"):** Halts at each router, letting students step through each forwarding hop one by one.
   - **Time-to-Live (TTL) Decrement:** Displays the initial TTL (64) decrementing at each hop in real-time (`64 → 63 → 62`).
   - Dynamic router processing pause with hop-by-hop forwarding explanations.

4. **Dynamic Routing Tables (RIB/FIB):**
   - Interactive tabbed display showing the live routing tables of **Router R1**, **Router R2**, and **Router R3**.
   - Reflects Directly Connected routes (`C`), Local interfaces (`L`), and Shortest Path First routes (`S*`).
   - Automatically marks routes as `Active (Primary)`, `Active (Backup via R2)`, or `Down (No Route)` when connections fail.

5. **Link State Controller & Failure Simulation:**
   - On/Off toggle controls for all three inter-router trunks (`R1 ↔ R3`, `R1 ↔ R2`, `R2 ↔ R3`).
   - Configurable link costs/metrics to observe how metric changes influence SPF path selection.

6. **Real-Time Transmission Console:**
   - Cisco IOS / Terminal-inspired logging box displaying timestamped events: `[TX-INIT]`, `[FORWARD]`, `[ROUTER-R1]`, `[LINK-STATE]`, `[ICMP-DROP]`, and `[RX-SUCCESS]`.

---

## 4. Verification & Testing Scenarios

The simulator includes a dedicated scenario selector in the top navigation bar to immediately verify the four required university scenarios:

### Test 1 – Normal Routing (Primary Path)
- **Setup:** All connections are active (`R1-R3: UP`, `R1-R2: UP`, `R2-R3: UP`).
- **Path Calculation:** Dijkstra evaluates both paths:
  - Path A (Primary): `PC-A → R1 → R3 → PC-B` (Cumulative Metric: $1 + 10 + 1 = 12$, Router Hops: 2)
  - Path B (Alternative): `PC-A → R1 → R2 → R3 → PC-B` (Cumulative Metric: $1 + 10 + 10 + 1 = 22$, Router Hops: 3)
- **Result:** Path A is selected as optimal. Packet travels directly from R1 to R3 and is delivered successfully to PC-B.

### Test 2 – Primary Link Failure (Failover Routing)
- **Setup:** Disable link `R1 ↔ R3`. Links `R1 ↔ R2` and `R2 ↔ R3` remain active.
- **Path Calculation:** Dijkstra detects link `R1 ↔ R3` is unavailable (cost = $\infty$). The algorithm recalculates and selects the alternative path:
  - Alternative Path: `PC-A → R1 → R2 → R3 → PC-B` (Cumulative Metric: 22, Router Hops: 3).
- **Result:** R1 updates its FIB to forward via `Gi0/2` to next-hop `10.1.2.2 (R2)`. The packet travels through R2 and reaches PC-B with TTL = 61.

### Test 3 – Complete Route Failure (Network Partition)
- **Setup:** Disable link `R1 ↔ R3` AND link `R1 ↔ R2`.
- **Path Calculation:** No graph edges exist from R1 to the destination subnet. Dijkstra returns `reachable = false`.
- **Result:** The system declares destination unreachable. Clicking "Send Packet" drops the packet at R1 and issues an **ICMP Type 3, Code 0 (Destination Network Unreachable)** error in the console.

### Test 4 – Connection Restoration
- **Setup:** Re-enable link `R1 ↔ R3` (or click "Reset All").
- **Path Calculation:** Dijkstra immediately detects the restoration of the lower-metric link (metric 10 vs 20).
- **Result:** Routing tables converge back to the primary path (`PC-A → R1 → R3 → PC-B`). The original shortest path is reinstated.

---

## 5. Networking Concepts Explained

### 1. Point-to-Point `/30` Subnets
A `/30` IPv4 subnet mask (`255.255.255.252`) leaves 2 host bits ($2^2 = 4$ total addresses). Two addresses are reserved (Network ID and Broadcast), leaving exactly 2 usable host addresses (e.g., `.1` and `.2`). This conserves address space on dedicated point-to-point router links.

### 2. Next-Hop Routing
Unlike circuit-switched networks, IP networks employ packet switching where routers do not keep full end-to-end paths in memory. Instead, routers perform **hop-by-hop forwarding**:
1. Inspect the destination IP in the Layer 3 header (`192.168.3.50`).
2. Perform a longest-prefix match against the routing table (`192.168.3.0/24`).
3. Decrement the IPv4 Time-to-Live (TTL) field by 1 to prevent infinite routing loops.
4. Rewrite the Layer 2 Ethernet frame header and forward out the specified egress interface toward the Next-Hop IP.

### 3. Dijkstra's Algorithm in Link-State Protocols
Routing protocols like **OSPF (Open Shortest Path First)** and **IS-IS** use Dijkstra's algorithm. Each router floods Link-State Advertisements (LSAs) to build an identical Link-State Database (LSDB) representing the complete network topology graph. Each router then runs Dijkstra with itself as the root node to generate a Shortest Path Tree (SPT).

### 4. Network Resilience & Convergence
When a physical connection fails, routers detect the loss of carrier or missed keepalive hellos. The failure triggers topology recalculation and routing table convergence. Network redundancy ensures uninterrupted connectivity through secondary pathways.

### 5. Educational Scope Note
This simulator is an educational model designed for **ITEC 300** to illustrate Dijkstra shortest-path calculations, next-hop forwarding decisions, and link failure recovery in an accessible web interface. It serves as a visual teaching aid rather than an RFC implementation of OSPF or RIP.

---

## 6. How to Run Locally

Because the application is built using standard HTML5, CSS3, and vanilla JavaScript without external libraries or package managers, running it requires no installation:

### Option A: Direct Browser Launch (Simplest)
1. Open the project folder `CCN Project`.
2. Double-click `index.html` (or right-click and choose **Open With > Google Chrome / Microsoft Edge / Firefox**).
3. The simulator runs instantly in your browser!

### Option B: Local HTTP Server (Python)
If you prefer running via a local web server:
```bash
# Navigate to the project directory
cd "CCN Project"

# Start Python's built-in HTTP server
python -m http.server 8000
```
Then open your web browser and navigate to:
```
http://localhost:8000
```

### Option C: VS Code Live Server
1. Open the `CCN Project` folder in VS Code.
2. If installed, click **Go Live** on the bottom status bar, or right-click `index.html` and select **Open with Live Server**.

---

## 7. Project File Structure

```
CCN Project/
│
├── index.html       # Semantic HTML5 layout, interactive SVG topology diagram,
│                    # diagnostic panels, routing tables, and concepts guide
│
├── style.css        # Professional navy/slate/cyan styling, responsive Grid &
│                    # Flexbox layouts, SVG animations, and status indicators
│
├── script.js        # Core JavaScript application logic:
│                    # - Graph data model and addressing state
│                    # - Dijkstra's shortest path algorithm (SPF)
│                    # - Dynamic routing table generator (FIB)
│                    # - Packet animation engine and hop-by-hop forwarding
│                    # - Link state controller and test scenario presets
│
└── README.md        # Comprehensive documentation, networking theory,
                     # scenario validation guide, and local instructions
```

---

## 8. Summary of JavaScript Logic & Key Functions

- `runDijkstra(startNode, endNode)`: Computes the lowest-cost path from source to target. Skips inactive links, evaluates neighbor costs, and reconstructs the ordered list of visited nodes.
- `recalculateAndRenderTopology()`: Invoked upon any link state change or metric modification. Re-runs Dijkstra, updates SVG link classes (`path-highlight`, `failed`), toggles failure markers, and refreshes status banners.
- `generateRoutingTableForRouter(routerId)`: Dynamically builds the Forwarding Information Base (FIB) for R1, R2, or R3, mapping destination subnets to next-hop IPs, egress interfaces, metrics, and route statuses.
- `transmitPacket(isStepMode)`: Controls packet animation across SVG coordinates. Decrements TTL at each router hop, logs Layer 3 inspection decisions, handles mid-transit link cuts, and issues ICMP errors when routes are unreachable.
- `applyScenario(scenarioKey)`: Instantly configures network links to reproduce university grading test cases (Test 1 through Test 4).

---

*Developed for ITEC 300 – Computer Communications and Networking.*
