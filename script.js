/**
 * Routing Path Simulator - Core Logic & Networking Simulation
 * Course: ITEC 300 - Computer Communications and Networking
 * 
 * Demonstrates:
 * - Network Graph Modeling & Subnet Addressing
 * - Dijkstra's Shortest Path Algorithm (SPF)
 * - Hop-by-Hop Next-Hop IP Forwarding & TTL Processing
 * - Network Link Failure, Convergence, and Alternative Routing
 * - ICMP Destination Unreachable Generation
 */

(function () {
  'use strict';

  /* ==========================================================================
     1. Network Topology Definition & Addressing Scheme
     ========================================================================== */

  // Coordinates matching the SVG viewBox (920 x 460)
  const NODE_COORDINATES = {
    'PC-A': { x: 120, y: 230, label: 'Source Host (PC-A)', ip: '192.168.1.10', mask: '/24', gw: '192.168.1.1', type: 'host' },
    'R1':   { x: 280, y: 230, label: 'Router R1', ip: '10.1.3.1', type: 'router' },
    'R2':   { x: 460, y: 90,  label: 'Router R2', ip: '10.1.2.2', type: 'router' },
    'R3':   { x: 640, y: 230, label: 'Router R3', ip: '10.1.3.2', type: 'router' },
    'PC-B': { x: 800, y: 230, label: 'Destination Host (PC-B)', ip: '192.168.3.50', mask: '/24', gw: '192.168.3.1', type: 'host' }
  };

  // Network Links Data Model
  const networkLinks = {
    'source-r1': {
      id: 'source-r1',
      u: 'PC-A',
      v: 'R1',
      cost: 1,
      active: true,
      subnet: '192.168.1.0/24',
      type: 'access',
      interfaces: { 'PC-A': 'eth0 (192.168.1.10)', 'R1': 'Gi0/0 (192.168.1.1)' },
      svgLineId: 'link-source-r1'
    },
    'r1-r3': {
      id: 'r1-r3',
      u: 'R1',
      v: 'R3',
      cost: 10,
      active: true,
      subnet: '10.1.3.0/30',
      type: 'core-primary',
      interfaces: { 'R1': 'Gi0/1 (10.1.3.1)', 'R3': 'Gi0/1 (10.1.3.2)' },
      svgLineId: 'link-r1-r3',
      failBadgeId: 'fail-badge-r1-r3',
      tagId: 'tag-r1-r3'
    },
    'r1-r2': {
      id: 'r1-r2',
      u: 'R1',
      v: 'R2',
      cost: 10,
      active: true,
      subnet: '10.1.2.0/30',
      type: 'core-alt',
      interfaces: { 'R1': 'Gi0/2 (10.1.2.1)', 'R2': 'Gi0/1 (10.1.2.2)' },
      svgLineId: 'link-r1-r2',
      failBadgeId: 'fail-badge-r1-r2',
      tagId: 'tag-r1-r2'
    },
    'r2-r3': {
      id: 'r2-r3',
      u: 'R2',
      v: 'R3',
      cost: 10,
      active: true,
      subnet: '10.2.3.0/30',
      type: 'core-alt',
      interfaces: { 'R2': 'Gi0/2 (10.2.3.1)', 'R3': 'Gi0/2 (10.2.3.2)' },
      svgLineId: 'link-r2-r3',
      failBadgeId: 'fail-badge-r2-r3',
      tagId: 'tag-r2-r3'
    },
    'r3-dest': {
      id: 'r3-dest',
      u: 'R3',
      v: 'PC-B',
      cost: 1,
      active: true,
      subnet: '192.168.3.0/24',
      type: 'access',
      interfaces: { 'R3': 'Gi0/0 (192.168.3.1)', 'PC-B': 'eth0 (192.168.3.50)' },
      svgLineId: 'link-r3-dest'
    }
  };

  // State Management
  const simState = {
    currentPathResult: null,
    isTransmitting: false,
    activeHopIndex: 0,
    activeRouterTab: 'R1',
    animationSpeedMs: 900,
    currentStepResolve: null,
    inStepMode: false,
    currentPacketTtl: 64
  };

  /* ==========================================================================
     2. Dijkstra's Shortest Path Algorithm
     ========================================================================== */

  /**
   * Builds an adjacency list from the active links in the network graph.
   * If a link is disabled (link.active === false), it is excluded from the graph.
   */
  function buildAdjacencyGraph() {
    const graph = {};
    Object.keys(NODE_COORDINATES).forEach(node => {
      graph[node] = [];
    });

    Object.values(networkLinks).forEach(link => {
      if (link.active) {
        graph[link.u].push({ node: link.v, cost: link.cost, linkId: link.id });
        graph[link.v].push({ node: link.u, cost: link.cost, linkId: link.id });
      }
    });

    return graph;
  }

  /**
   * Computes the shortest path between startNode and endNode using Dijkstra's Algorithm.
   * @param {string} startNode
   * @param {string} endNode
   * @returns {Object} { reachable: boolean, path: Array, totalCost: number, hops: number, steps: Array }
   */
  function runDijkstra(startNode, endNode) {
    const graph = buildAdjacencyGraph();
    const distances = {};
    const previous = {};
    const unvisited = new Set(Object.keys(NODE_COORDINATES));

    // Initialization
    Object.keys(NODE_COORDINATES).forEach(node => {
      distances[node] = Infinity;
      previous[node] = null;
    });
    distances[startNode] = 0;

    while (unvisited.size > 0) {
      // Find unvisited node with smallest distance
      let closestNode = null;
      let smallestDist = Infinity;

      unvisited.forEach(node => {
        if (distances[node] < smallestDist) {
          smallestDist = distances[node];
          closestNode = node;
        }
      });

      // If smallest distance is Infinity, remaining nodes are unreachable
      if (closestNode === null || smallestDist === Infinity) {
        break;
      }

      // If we reached the target node, we can stop
      if (closestNode === endNode) {
        break;
      }

      unvisited.delete(closestNode);

      // Evaluate neighbors
      const neighbors = graph[closestNode] || [];
      for (const neighbor of neighbors) {
        if (!unvisited.has(neighbor.node)) continue;

        const candidateDist = distances[closestNode] + neighbor.cost;
        if (candidateDist < distances[neighbor.node]) {
          distances[neighbor.node] = candidateDist;
          previous[neighbor.node] = closestNode;
        }
      }
    }

    // Reconstruct path
    const path = [];
    let curr = endNode;
    while (curr !== null) {
      path.unshift(curr);
      curr = previous[curr];
    }

    // Check if path actually connects start to end
    if (path.length > 0 && path[0] === startNode && distances[endNode] !== Infinity) {
      // Calculate router hops (nodes that are routers in the path)
      const routerHops = path.filter(n => NODE_COORDINATES[n].type === 'router').length;
      return {
        reachable: true,
        path: path,
        totalCost: distances[endNode],
        hops: routerHops
      };
    } else {
      return {
        reachable: false,
        path: [],
        totalCost: Infinity,
        hops: 0
      };
    }
  }

  /* ==========================================================================
     3. Routing Tables Generator (Dynamic RIB/FIB)
     ========================================================================== */

  /**
   * Generates a realistic routing table for a specified router based on link states
   * and Dijkstra SPF calculations from that router's viewpoint.
   */
  function generateRoutingTableForRouter(routerId) {
    const entries = [];

    // Table mapping for R1
    if (routerId === 'R1') {
      // 1. Local LAN: 192.168.1.0/24 (Directly Connected)
      entries.push({
        dest: '192.168.1.0/24',
        mask: '255.255.255.0',
        nextHop: 'Directly Connected',
        outInterface: 'Gi0/0',
        metric: 0,
        type: 'C',
        status: networkLinks['source-r1'].active ? 'Active' : 'Down'
      });

      // 2. Point-to-Point Link R1-R3: 10.1.3.0/30
      entries.push({
        dest: '10.1.3.0/30',
        mask: '255.255.255.252',
        nextHop: 'Directly Connected',
        outInterface: 'Gi0/1',
        metric: 0,
        type: 'C',
        status: networkLinks['r1-r3'].active ? 'Active' : 'Down'
      });

      // 3. Point-to-Point Link R1-R2: 10.1.2.0/30
      entries.push({
        dest: '10.1.2.0/30',
        mask: '255.255.255.252',
        nextHop: 'Directly Connected',
        outInterface: 'Gi0/2',
        metric: 0,
        type: 'C',
        status: networkLinks['r1-r2'].active ? 'Active' : 'Down'
      });

      // 4. Remote Subnet: 192.168.3.0/24 (Destination LAN)
      // Determine best path from R1 to R3 using Dijkstra from R1
      const spfToR3 = runDijkstra('R1', 'R3');
      if (spfToR3.reachable) {
        const nextNode = spfToR3.path[1];
        if (nextNode === 'R3') {
          entries.push({
            dest: '192.168.3.0/24',
            mask: '255.255.255.0',
            nextHop: '10.1.3.2 (R3 Gi0/1)',
            outInterface: 'Gi0/1',
            metric: spfToR3.totalCost + 1,
            type: 'S*',
            status: 'Active (Primary)'
          });
        } else if (nextNode === 'R2') {
          entries.push({
            dest: '192.168.3.0/24',
            mask: '255.255.255.0',
            nextHop: '10.1.2.2 (R2 Gi0/1)',
            outInterface: 'Gi0/2',
            metric: spfToR3.totalCost + 1,
            type: 'S*',
            status: 'Active (Backup via R2)'
          });
        }
      } else {
        entries.push({
          dest: '192.168.3.0/24',
          mask: '255.255.255.0',
          nextHop: 'None (Unreachable)',
          outInterface: 'Null0',
          metric: 9999,
          type: 'S*',
          status: 'Down (No Route)'
        });
      }
    }

    // Table mapping for R2
    else if (routerId === 'R2') {
      // 1. Point-to-Point Link R1-R2: 10.1.2.0/30
      entries.push({
        dest: '10.1.2.0/30',
        mask: '255.255.255.252',
        nextHop: 'Directly Connected',
        outInterface: 'Gi0/1',
        metric: 0,
        type: 'C',
        status: networkLinks['r1-r2'].active ? 'Active' : 'Down'
      });

      // 2. Point-to-Point Link R2-R3: 10.2.3.0/30
      entries.push({
        dest: '10.2.3.0/30',
        mask: '255.255.255.252',
        nextHop: 'Directly Connected',
        outInterface: 'Gi0/2',
        metric: 0,
        type: 'C',
        status: networkLinks['r2-r3'].active ? 'Active' : 'Down'
      });

      // 3. Remote Source Subnet: 192.168.1.0/24
      const spfToR1 = runDijkstra('R2', 'R1');
      if (spfToR1.reachable) {
        entries.push({
          dest: '192.168.1.0/24',
          mask: '255.255.255.0',
          nextHop: '10.1.2.1 (R1 Gi0/2)',
          outInterface: 'Gi0/1',
          metric: spfToR1.totalCost + 1,
          type: 'S*',
          status: 'Active'
        });
      } else {
        entries.push({
          dest: '192.168.1.0/24',
          mask: '255.255.255.0',
          nextHop: 'None (Unreachable)',
          outInterface: 'Null0',
          metric: 9999,
          type: 'S*',
          status: 'Down'
        });
      }

      // 4. Remote Destination Subnet: 192.168.3.0/24
      const spfToR3 = runDijkstra('R2', 'R3');
      if (spfToR3.reachable) {
        entries.push({
          dest: '192.168.3.0/24',
          mask: '255.255.255.0',
          nextHop: '10.2.3.2 (R3 Gi0/2)',
          outInterface: 'Gi0/2',
          metric: spfToR3.totalCost + 1,
          type: 'S*',
          status: 'Active'
        });
      } else {
        entries.push({
          dest: '192.168.3.0/24',
          mask: '255.255.255.0',
          nextHop: 'None (Unreachable)',
          outInterface: 'Null0',
          metric: 9999,
          type: 'S*',
          status: 'Down'
        });
      }
    }

    // Table mapping for R3
    else if (routerId === 'R3') {
      // 1. Local LAN: 192.168.3.0/24 (Directly Connected)
      entries.push({
        dest: '192.168.3.0/24',
        mask: '255.255.255.0',
        nextHop: 'Directly Connected',
        outInterface: 'Gi0/0',
        metric: 0,
        type: 'C',
        status: networkLinks['r3-dest'].active ? 'Active' : 'Down'
      });

      // 2. Point-to-Point Link R1-R3: 10.1.3.0/30
      entries.push({
        dest: '10.1.3.0/30',
        mask: '255.255.255.252',
        nextHop: 'Directly Connected',
        outInterface: 'Gi0/1',
        metric: 0,
        type: 'C',
        status: networkLinks['r1-r3'].active ? 'Active' : 'Down'
      });

      // 3. Point-to-Point Link R2-R3: 10.2.3.0/30
      entries.push({
        dest: '10.2.3.0/30',
        mask: '255.255.255.252',
        nextHop: 'Directly Connected',
        outInterface: 'Gi0/2',
        metric: 0,
        type: 'C',
        status: networkLinks['r2-r3'].active ? 'Active' : 'Down'
      });

      // 4. Remote Subnet: 192.168.1.0/24 (Source LAN)
      const spfToR1 = runDijkstra('R3', 'R1');
      if (spfToR1.reachable) {
        const nextNode = spfToR1.path[1];
        if (nextNode === 'R1') {
          entries.push({
            dest: '192.168.1.0/24',
            mask: '255.255.255.0',
            nextHop: '10.1.3.1 (R1 Gi0/1)',
            outInterface: 'Gi0/1',
            metric: spfToR1.totalCost + 1,
            type: 'S*',
            status: 'Active (Primary)'
          });
        } else if (nextNode === 'R2') {
          entries.push({
            dest: '192.168.1.0/24',
            mask: '255.255.255.0',
            nextHop: '10.2.3.1 (R2 Gi0/2)',
            outInterface: 'Gi0/2',
            metric: spfToR1.totalCost + 1,
            type: 'S*',
            status: 'Active (Backup via R2)'
          });
        }
      } else {
        entries.push({
          dest: '192.168.1.0/24',
          mask: '255.255.255.0',
          nextHop: 'None (Unreachable)',
          outInterface: 'Null0',
          metric: 9999,
          type: 'S*',
          status: 'Down (No Route)'
        });
      }
    }

    return entries;
  }

  /* ==========================================================================
     4. UI Render & State Synchronization
     ========================================================================== */

  // DOM Elements
  const statusBanner = document.getElementById('statusBanner');
  const routeStatusPill = document.getElementById('routeStatusPill');
  const routeStatusText = document.getElementById('routeStatusText');
  const hopCountDisplay = document.getElementById('hopCountDisplay');
  const pathCostDisplay = document.getElementById('pathCostDisplay');
  const activePathDisplay = document.getElementById('activePathDisplay');

  const diagSrcIp = document.getElementById('diagSrcIp');
  const diagDstIp = document.getElementById('diagDstIp');
  const diagDecision = document.getElementById('diagDecision');
  const diagHopNode = document.getElementById('diagHopNode');
  const hopExplanation = document.getElementById('hopExplanation');
  const packetStateBadge = document.getElementById('packetStateBadge');

  const routingTableBody = document.getElementById('routingTableBody');
  const consoleLog = document.getElementById('consoleLog');
  const clearLogBtn = document.getElementById('clearLogBtn');

  const sendPacketBtn = document.getElementById('sendPacketBtn');
  const stepPacketBtn = document.getElementById('stepPacketBtn');
  const animSpeedSelect = document.getElementById('animSpeed');
  const scenarioPresetSelect = document.getElementById('scenarioPreset');
  const resetAllBtn = document.getElementById('resetAllBtn');

  const packetLayer = document.getElementById('packetLayer');
  const packetTooltipText = document.getElementById('packetTooltipText');

  /**
   * Appends a formatted line to the terminal console log.
   */
  function logEvent(type, prefix, message) {
    const now = new Date();
    const timestamp = `[${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}]`;

    const line = document.createElement('div');
    line.className = `log-line ${type}`;

    const timeSpan = document.createElement('span');
    timeSpan.className = 'log-time';
    timeSpan.textContent = timestamp;

    const prefixSpan = document.createElement('span');
    prefixSpan.className = 'log-prefix';
    prefixSpan.textContent = `[${prefix}]`;

    const msgSpan = document.createElement('span');
    msgSpan.className = 'log-msg';
    msgSpan.innerHTML = message;

    line.appendChild(timeSpan);
    line.appendChild(prefixSpan);
    line.appendChild(msgSpan);

    consoleLog.appendChild(line);
    consoleLog.scrollTop = consoleLog.scrollHeight;
  }

  /**
   * Recalculates shortest path and updates all visual indicators.
   */
  function recalculateAndRenderTopology() {
    const result = runDijkstra('PC-A', 'PC-B');
    simState.currentPathResult = result;

    // 1. Update SVG Link styles (active, failed, highlight)
    Object.values(networkLinks).forEach(link => {
      const lineEl = document.getElementById(link.svgLineId);
      const failBadge = link.failBadgeId ? document.getElementById(link.failBadgeId) : null;
      const tagEl = link.tagId ? document.getElementById(link.tagId) : null;
      const linkCard = document.getElementById(`linkCard-${link.id}`);
      const toggleBtn = document.getElementById(`toggleBtn-${link.id}`);

      if (lineEl) {
        lineEl.classList.remove('failed', 'path-highlight');
        if (!link.active) {
          lineEl.classList.add('failed');
        }
      }

      if (failBadge) {
        failBadge.style.display = link.active ? 'none' : 'block';
      }

      // Update Link State Controller UI
      if (linkCard && toggleBtn) {
        if (link.active) {
          linkCard.classList.remove('down');
          toggleBtn.className = 'btn btn-toggle btn-link-active';
          toggleBtn.querySelector('.btn-label').textContent = 'Active (Connected)';
        } else {
          linkCard.classList.add('down');
          toggleBtn.className = 'btn btn-toggle btn-link-down';
          toggleBtn.querySelector('.btn-label').textContent = 'Failed (Link Severed)';
        }
      }
    });

    // 2. Highlight Active Path on Topology
    if (result.reachable && result.path.length > 1) {
      for (let i = 0; i < result.path.length - 1; i++) {
        const u = result.path[i];
        const v = result.path[i + 1];
        // Find matching link
        const matchingLink = Object.values(networkLinks).find(
          l => (l.u === u && l.v === v) || (l.u === v && l.v === u)
        );
        if (matchingLink) {
          const lineEl = document.getElementById(matchingLink.svgLineId);
          if (lineEl) {
            lineEl.classList.add('path-highlight');
          }
        }
      }
    }

    // 3. Update Banner & Status Pills
    if (result.reachable) {
      const isDirectPrimary = result.path.includes('R1') && result.path.includes('R3') && !result.path.includes('R2');
      if (isDirectPrimary) {
        routeStatusPill.className = 'status-pill active';
        routeStatusText.innerHTML = 'Primary Route Active: Source &rarr; R1 &rarr; R3 &rarr; Destination';
        diagDecision.textContent = 'Dijkstra: Optimal Primary Route';
      } else {
        routeStatusPill.className = 'status-pill warning';
        routeStatusText.innerHTML = 'Alternative Failover Route: Source &rarr; R1 &rarr; R2 &rarr; R3 &rarr; Destination';
        diagDecision.textContent = 'Dijkstra: Alternative Reroute via R2';
      }

      hopCountDisplay.textContent = result.hops;
      pathCostDisplay.textContent = result.totalCost;
      activePathDisplay.textContent = result.path.join(' → ');

      if (!simState.isTransmitting) {
        packetStateBadge.textContent = 'Route Converged & Ready';
        packetStateBadge.style.color = '#34d399';
        diagHopNode.textContent = 'Standby at PC-A (192.168.1.10)';
        hopExplanation.innerHTML = `<strong>Topology Converged:</strong> Shortest path calculated via Dijkstra SPF is <code>${result.path.join(' &rarr; ')}</code> with total metric <strong>${result.totalCost}</strong> and <strong>${result.hops}</strong> router hops.`;
      }
    } else {
      routeStatusPill.className = 'status-pill error';
      routeStatusText.innerHTML = 'Network Partitioned &bull; Destination Unreachable (No Route)';
      hopCountDisplay.textContent = '0 (Unreachable)';
      pathCostDisplay.textContent = 'Infinity';
      activePathDisplay.textContent = 'None (Broken Path)';
      diagDecision.textContent = 'Dijkstra: No Route to Host';

      if (!simState.isTransmitting) {
        packetStateBadge.textContent = 'Unreachable';
        packetStateBadge.style.color = '#f87171';
        diagHopNode.textContent = 'Communication Severed';
        hopExplanation.innerHTML = `<strong>Network Partition Warning:</strong> All paths between PC-A and PC-B are severed. Router R1 cannot resolve a valid egress interface. Any packets will trigger an <strong>ICMP Destination Unreachable (Type 3, Code 0)</strong> error.`;
      }
    }

    // 4. Update the Routing Table Display for active tab
    renderRoutingTable();
  }

  /**
   * Renders the routing table rows for the currently selected router tab.
   */
  function renderRoutingTable() {
    const routerId = simState.activeRouterTab;
    const entries = generateRoutingTableForRouter(routerId);

    routingTableBody.innerHTML = '';
    entries.forEach(entry => {
      const row = document.createElement('tr');

      const isDown = entry.status.includes('Down');
      const statusBadgeClass = isDown ? 'down' : 'active';

      row.innerHTML = `
        <td><strong>${entry.dest}</strong></td>
        <td>${entry.mask}</td>
        <td>${entry.nextHop}</td>
        <td><code>${entry.outInterface}</code></td>
        <td>${entry.metric}</td>
        <td><span class="badge" style="font-size: 0.72rem;">${entry.type}</span></td>
        <td><span class="route-status-badge ${statusBadgeClass}">${entry.status}</span></td>
      `;
      routingTableBody.appendChild(row);
    });
  }

  /* ==========================================================================
     5. Packet Transmission & Animation Engine
     ========================================================================== */

  /**
   * Animates SVG packet element smoothly between two coordinates.
   * Returns a promise that resolves when the transition completes.
   */
  function animatePacketSegment(startCoord, endCoord, durationMs) {
    return new Promise(resolve => {
      const startTime = performance.now();

      function step(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / durationMs, 1);
        
        // Linear / ease-in-out interpolation
        const easeProgress = 0.5 - Math.cos(progress * Math.PI) / 2;
        const currentX = startCoord.x + (endCoord.x - startCoord.x) * easeProgress;
        const currentY = startCoord.y + (endCoord.y - startCoord.y) * easeProgress;

        packetLayer.setAttribute('transform', `translate(${currentX}, ${currentY})`);

        if (progress < 1) {
          requestAnimationFrame(step);
        } else {
          resolve();
        }
      }

      requestAnimationFrame(step);
    });
  }

  /**
   * Highlights the node currently processing the packet.
   */
  function setNodeActiveHighlight(nodeId, isActive) {
    const nodeEl = document.getElementById(
      nodeId === 'PC-A' ? 'node-source' :
      nodeId === 'PC-B' ? 'node-dest' :
      `node-${nodeId.toLowerCase()}`
    );
    if (nodeEl) {
      if (isActive) {
        nodeEl.classList.add('active-hop');
      } else {
        nodeEl.classList.remove('active-hop');
      }
    }
  }

  /**
   * Core function to execute packet transmission along calculated path.
   */
  async function transmitPacket(isStepMode = false) {
    if (simState.isTransmitting) return;

    // Recalculate shortest path immediately before transmission
    const result = runDijkstra('PC-A', 'PC-B');
    simState.currentPathResult = result;

    logEvent('info', 'TX-INIT', `Packet transmission initiated: Source <code>192.168.1.10</code> &rarr; Destination <code>192.168.3.50</code>.`);

    if (!result.reachable) {
      logEvent('error', 'ICMP-DROP', `<strong>Delivery Failed!</strong> No route to destination <code>192.168.3.50</code>. R1 routing table lookup returned Null0.`);
      logEvent('error', 'ICMP', `Generated <strong>ICMP Type 3, Code 0 (Destination Network Unreachable)</strong> back to PC-A.`);
      packetStateBadge.textContent = 'Dropped: No Route (ICMP Unreachable)';
      packetStateBadge.style.color = '#f87171';
      hopExplanation.innerHTML = `<span style="color:#f87171;"><strong>Transmission Aborted:</strong> Network topology has no viable path to host <code>192.168.3.50</code>. Packet dropped at PC-A/R1 boundary.</span>`;
      return;
    }

    simState.isTransmitting = true;
    simState.inStepMode = isStepMode;
    sendPacketBtn.disabled = true;
    stepPacketBtn.disabled = true;
    simState.currentPacketTtl = 64;

    const path = result.path;
    const startCoord = NODE_COORDINATES[path[0]];

    // Show and position packet at start node
    packetLayer.style.display = 'block';
    packetLayer.setAttribute('transform', `translate(${startCoord.x}, ${startCoord.y})`);
    packetTooltipText.textContent = `TTL: ${simState.currentPacketTtl} • IP Pkt`;

    logEvent('forward', 'SRC-HOST', `<strong>PC-A (192.168.1.10):</strong> Target <code>192.168.3.50</code> is remote. Encapsulating IP packet in Ethernet frame directed to Default Gateway R1 (<code>192.168.1.1</code>).`);

    // Traverse each hop
    for (let i = 0; i < path.length - 1; i++) {
      const fromNode = path[i];
      const toNode = path[i + 1];
      const fromCoord = NODE_COORDINATES[fromNode];
      const toCoord = NODE_COORDINATES[toNode];

      setNodeActiveHighlight(fromNode, true);
      diagHopNode.textContent = `At ${fromNode} (${NODE_COORDINATES[fromNode].label})`;
      packetStateBadge.textContent = `Forwarding: ${fromNode} → ${toNode}`;
      packetStateBadge.style.color = '#38bdf8';

      // If stepping, wait for user click
      if (simState.inStepMode) {
        stepPacketBtn.disabled = false;
        hopExplanation.innerHTML = `<strong>Step Mode:</strong> Packet is paused at <code>${fromNode}</code>. Click <strong>"Step Hop"</strong> to forward packet across link to <code>${toNode}</code>.`;
        await new Promise(res => { simState.currentStepResolve = res; });
        stepPacketBtn.disabled = true;
      }

      // Check if link was broken during transmission
      const matchingLink = Object.values(networkLinks).find(
        l => (l.u === fromNode && l.v === toNode) || (l.u === toNode && l.v === fromNode)
      );

      if (matchingLink && !matchingLink.active) {
        logEvent('error', 'LINK-DOWN', `Link between <code>${fromNode}</code> and <code>${toNode}</code> went DOWN during transit! Packet dropped in flight.`);
        packetStateBadge.textContent = 'Dropped: Link Failed Mid-Flight';
        packetStateBadge.style.color = '#ef4444';
        packetLayer.style.display = 'none';
        setNodeActiveHighlight(fromNode, false);
        simState.isTransmitting = false;
        sendPacketBtn.disabled = false;
        stepPacketBtn.disabled = false;
        return;
      }

      // Animate packet along segment
      await animatePacketSegment(fromCoord, toCoord, simState.animationSpeedMs);
      setNodeActiveHighlight(fromNode, false);
      setNodeActiveHighlight(toNode, true);

      // Packet reached next node: router processing logic
      if (NODE_COORDINATES[toNode].type === 'router') {
        simState.currentPacketTtl -= 1;
        packetTooltipText.textContent = `TTL: ${simState.currentPacketTtl} • IP Pkt`;

        // Determine egress interface and next hop from router's table
        const remainingTarget = path[i + 2] || 'PC-B';
        const linkNext = Object.values(networkLinks).find(
          l => (l.u === toNode && l.v === remainingTarget) || (l.u === remainingTarget && l.v === toNode)
        );
        const outIface = linkNext ? (linkNext.interfaces[toNode] || 'WAN') : 'Gi0/1';

        logEvent('forward', `ROUTER-${toNode}`, `<strong>${toNode}:</strong> IP lookup for <code>192.168.3.50</code> matched prefix <code>192.168.3.0/24</code>. TTL decremented to <strong>${simState.currentPacketTtl}</strong>. Forwarding via <code>${outIface}</code>.`);
        hopExplanation.innerHTML = `<strong>Hop Decision at ${toNode}:</strong> Consulted routing table for destination <code>192.168.3.50</code>. Matched route via <code>${outIface}</code>. Decremented TTL from <code>${simState.currentPacketTtl + 1}</code> to <code>${simState.currentPacketTtl}</code>.`;

        // Brief processing delay at router
        await new Promise(r => setTimeout(r, Math.max(simState.animationSpeedMs * 0.4, 250)));
      }
    }

    // Packet Arrived at Destination Host PC-B
    const destNode = path[path.length - 1];
    setNodeActiveHighlight(destNode, true);
    diagHopNode.textContent = `Delivered to PC-B (192.168.3.50)`;
    packetStateBadge.textContent = 'Packet Delivered Successfully';
    packetStateBadge.style.color = '#34d399';

    logEvent('success', 'RX-SUCCESS', `<strong>Success!</strong> Packet received by destination host <strong>PC-B (192.168.3.50)</strong>. Received TTL: <strong>${simState.currentPacketTtl}</strong>. Total router hops: <strong>${result.hops}</strong>.`);
    hopExplanation.innerHTML = `<span style="color:#34d399;"><strong>Packet Delivered!</strong> Destination host <code>192.168.3.50</code> accepted Layer 3 packet with final TTL = <code>${simState.currentPacketTtl}</code> across <code>${result.path.join(' &rarr; ')}</code>.</span>`;

    // Visual celebration: keep highlighted briefly, then hide packet
    await new Promise(r => setTimeout(r, 1200));
    setNodeActiveHighlight(destNode, false);
    packetLayer.style.display = 'none';

    simState.isTransmitting = false;
    simState.inStepMode = false;
    sendPacketBtn.disabled = false;
    stepPacketBtn.disabled = false;
  }

  /* ==========================================================================
     6. Connection Failure & Link State Controls
     ========================================================================== */

  /**
   * Toggles the operational state (UP / DOWN) of a network link.
   */
  function toggleLink(linkId) {
    const link = networkLinks[linkId];
    if (!link) return;

    link.active = !link.active;

    if (link.active) {
      logEvent('info', 'LINK-STATE', `Interface connection <strong>${link.id.toUpperCase()}</strong> restored to state <strong>UP</strong>.`);
    } else {
      logEvent('warning', 'LINK-STATE', `Interface connection <strong>${link.id.toUpperCase()}</strong> changed state to <strong>DOWN</strong> (Simulated Link Severed).`);
    }

    // Set scenario dropdown to custom if manual toggle was made
    scenarioPresetSelect.value = 'custom';

    // Recalculate Dijkstra and update topology
    recalculateAndRenderTopology();
  }

  /**
   * Updates a link's cost / metric and triggers recalculation.
   */
  function updateLinkCost(linkId, newCost) {
    const link = networkLinks[linkId];
    if (!link) return;

    const parsedCost = parseInt(newCost, 10);
    if (!isNaN(parsedCost) && parsedCost > 0) {
      link.cost = parsedCost;
      logEvent('info', 'METRIC-CHANGE', `Metric for link <code>${link.id.toUpperCase()}</code> changed to <strong>${parsedCost}</strong>.`);

      // Update the SVG label text dynamically
      if (link.tagId) {
        const tagEl = document.getElementById(link.tagId);
        if (tagEl) {
          const subText = tagEl.querySelector('.label-text-sub');
          if (subText) {
            subText.textContent = `${link.subnet} • Metric: ${parsedCost}`;
          }
        }
      }

      recalculateAndRenderTopology();
    }
  }

  /**
   * Synchronizes SVG link metric text with data model.
   */
  function syncSvgLinkLabels() {
    ['r1-r3', 'r1-r2', 'r2-r3'].forEach(lid => {
      const l = networkLinks[lid];
      if (l && l.tagId) {
        const tagEl = document.getElementById(l.tagId);
        if (tagEl) {
          const subText = tagEl.querySelector('.label-text-sub');
          if (subText) {
            subText.textContent = `${l.subnet} • Metric: ${l.cost}`;
          }
        }
      }
    });
  }

  /* ==========================================================================
     7. Standard Test Scenarios (Testing & Validation Section)
     ========================================================================== */

  /**
   * Loads one of the 4 university project testing scenarios.
   */
  function applyScenario(scenarioKey) {
    switch (scenarioKey) {
      case 'test1':
        // Test 1 – Normal routing (Primary link R1-R3 active, all links up)
        networkLinks['r1-r3'].active = true;
        networkLinks['r1-r2'].active = true;
        networkLinks['r2-r3'].active = true;
        networkLinks['r1-r3'].cost = 10;
        networkLinks['r1-r2'].cost = 10;
        networkLinks['r2-r3'].cost = 10;
        document.getElementById('cost-r1-r3').value = 10;
        document.getElementById('cost-r1-r2').value = 10;
        document.getElementById('cost-r2-r3').value = 10;
        logEvent('info', 'SCENARIO-1', `<strong>Test 1 Activated:</strong> Normal routing. All connections active. Primary path (R1 &rarr; R3) should be preferred.`);
        break;

      case 'test2':
        // Test 2 – Primary link failure (R1-R3 severed, alternative via R2 active)
        networkLinks['r1-r3'].active = false;
        networkLinks['r1-r2'].active = true;
        networkLinks['r2-r3'].active = true;
        logEvent('warning', 'SCENARIO-2', `<strong>Test 2 Activated:</strong> Primary Link Failure. Link R1 &harr; R3 severed. Path must recalculate through R2.`);
        break;

      case 'test3':
        // Test 3 – Complete route failure (All inter-router connections severed)
        networkLinks['r1-r3'].active = false;
        networkLinks['r1-r2'].active = false;
        networkLinks['r2-r3'].active = false;
        logEvent('error', 'SCENARIO-3', `<strong>Test 3 Activated:</strong> Complete Network Partition. All paths severed. Destination must be reported Unreachable.`);
        break;

      case 'test4':
        // Test 4 – Connection restoration (Restore all severed connections)
        networkLinks['r1-r3'].active = true;
        networkLinks['r1-r2'].active = true;
        networkLinks['r2-r3'].active = true;
        networkLinks['r1-r3'].cost = 10;
        networkLinks['r1-r2'].cost = 10;
        networkLinks['r2-r3'].cost = 10;
        document.getElementById('cost-r1-r3').value = 10;
        document.getElementById('cost-r1-r2').value = 10;
        document.getElementById('cost-r2-r3').value = 10;
        logEvent('success', 'SCENARIO-4', `<strong>Test 4 Activated:</strong> Connection Restoration. All links restored. Primary shortest route reinstated.`);
        break;

      case 'custom':
      default:
        break;
    }

    syncSvgLinkLabels();
    recalculateAndRenderTopology();
  }

  /* ==========================================================================
     8. Event Listeners & Initialization
     ========================================================================== */

  function setupEventListeners() {
    // 1. Send Packet Button
    sendPacketBtn.addEventListener('click', () => {
      transmitPacket(false);
    });

    // 2. Step Hop Button
    stepPacketBtn.addEventListener('click', () => {
      if (simState.isTransmitting && simState.currentStepResolve) {
        const resolve = simState.currentStepResolve;
        simState.currentStepResolve = null;
        resolve();
      } else {
        transmitPacket(true);
      }
    });

    // 3. Animation Speed
    animSpeedSelect.addEventListener('change', (e) => {
      simState.animationSpeedMs = parseInt(e.target.value, 10);
      logEvent('info', 'CONFIG', `Simulation animation speed set to <code>${e.target.options[e.target.selectedIndex].text}</code>.`);
    });

    // 4. Test Scenario Selector
    scenarioPresetSelect.addEventListener('change', (e) => {
      applyScenario(e.target.value);
    });

    // 5. Reset All Button
    resetAllBtn.addEventListener('click', () => {
      scenarioPresetSelect.value = 'test1';
      applyScenario('test1');
      logEvent('info', 'RESET', 'Topology state and simulation parameters reset to initial defaults.');
    });

    // 6. Router Table Tab Buttons (R1, R2, R3)
    const tabButtons = document.querySelectorAll('.tab-btn');
    tabButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        tabButtons.forEach(b => {
          b.classList.remove('active');
          b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        simState.activeRouterTab = btn.getAttribute('data-router');
        renderRoutingTable();
      });
    });

    // 7. Link Failure Toggle Buttons
    ['r1-r3', 'r1-r2', 'r2-r3'].forEach(linkId => {
      const btn = document.getElementById(`toggleBtn-${linkId}`);
      if (btn) {
        btn.addEventListener('click', () => toggleLink(linkId));
      }

      // Metric Input listeners
      const costInput = document.getElementById(`cost-${linkId}`);
      if (costInput) {
        costInput.addEventListener('change', (e) => {
          updateLinkCost(linkId, e.target.value);
        });
      }

      // Also allow clicking SVG link tags directly to toggle links!
      const svgTag = document.getElementById(`tag-${linkId}`);
      if (svgTag) {
        svgTag.style.cursor = 'pointer';
        svgTag.addEventListener('click', () => toggleLink(linkId));
      }
    });

    // 8. Clear Log Button
    clearLogBtn.addEventListener('click', () => {
      consoleLog.innerHTML = '';
      logEvent('info', 'SYSTEM', 'Console log cleared.');
    });

    // 9. Interactive SVG Router Nodes (Click to switch routing table tab)
    ['r1', 'r2', 'r3'].forEach(rId => {
      const nodeEl = document.getElementById(`node-${rId}`);
      if (nodeEl) {
        nodeEl.addEventListener('click', () => {
          const tabBtn = document.querySelector(`.tab-btn[data-router="${rId.toUpperCase()}"]`);
          if (tabBtn) {
            tabBtn.click();
          }
        });
      }
    });
  }

  // Self-Initialization on DOM ready
  document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    recalculateAndRenderTopology();
    logEvent('info', 'INIT', 'Routing Path Simulator initialized with Dijkstra SPF engine and interactive topology.');
  });

})();
