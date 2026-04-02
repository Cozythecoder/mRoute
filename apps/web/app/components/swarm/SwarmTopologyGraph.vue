<template>
  <div class="h-full w-full relative">
    <!-- SVG Topology Graph -->
    <svg
      ref="svgRef"
      class="w-full h-full"
      :viewBox="viewBox"
      preserveAspectRatio="xMidYMid meet"
    >
      <!-- Background Grid -->
      <defs>
        <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgb(55, 65, 81)" stroke-width="0.5"/>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#grid)" />

      <!-- Edges (Connections) -->
      <g class="edges">
        <line
          v-for="edge in edges"
          :key="`${edge.from}-${edge.to}`"
          :x1="getNodeX(edge.from)"
          :y1="getNodeY(edge.from)"
          :x2="getNodeX(edge.to)"
          :y2="getNodeY(edge.to)"
          :stroke="getEdgeColor(edge)"
          :stroke-width="getEdgeWidth(edge)"
          :stroke-dasharray="edge.bidirectional ? '' : '5,5'"
          class="transition-all duration-300"
        />
      </g>

      <!-- Nodes (Agents) -->
      <g class="nodes">
        <g
          v-for="node in positionedNodes"
          :key="node.id"
          :transform="`translate(${node.x}, ${node.y})`"
          class="cursor-pointer transition-all duration-300"
          :class="{ 'scale-110': selectedNode === node.id }"
          @click="$emit('select-node', node.id)"
        >
          <!-- Node Circle -->
          <circle
            :r="getNodeRadius(node)"
            :fill="getNodeFill(node)"
            :stroke="getNodeStroke(node)"
            stroke-width="3"
            class="transition-all duration-300"
          />

          <!-- Status Indicator Ring -->
          <circle
            :r="getNodeRadius(node) + 4"
            fill="none"
            :stroke="getStatusColor(node.status)"
            stroke-width="2"
            :stroke-dasharray="node.status === 'active' ? '' : '4,4'"
            :class="{ 'animate-pulse': node.status === 'active' }"
          />

          <!-- Role Icon Background -->
          <circle
            :r="16"
            :cy="-getNodeRadius(node) - 10"
            fill="rgb(31, 41, 55)"
            stroke="rgb(75, 85, 99)"
            stroke-width="1"
          />

          <!-- Role Label -->
          <text
            :y="-getNodeRadius(node) - 6"
            text-anchor="middle"
            fill="white"
            font-size="10"
            font-weight="bold"
          >
            {{ getRoleIcon(node.role) }}
          </text>

          <!-- Node Label -->
          <text
            :y="getNodeRadius(node) + 20"
            text-anchor="middle"
            fill="rgb(156, 163, 175)"
            font-size="11"
          >
            {{ truncateId(node.agentId) }}
          </text>

          <!-- Status Text -->
          <text
            :y="getNodeRadius(node) + 34"
            text-anchor="middle"
            :fill="getStatusColor(node.status)"
            font-size="9"
          >
            {{ node.status }}
          </text>
        </g>
      </g>
    </svg>

    <!-- Legend -->
    <div class="absolute bottom-4 left-4 bg-gray-900/90 border border-gray-700 rounded-lg p-3 space-y-2">
      <h4 class="text-xs font-medium text-gray-400 mb-2">Topology Legend</h4>
      <div class="space-y-1 text-xs">
        <div class="flex items-center gap-2">
          <div class="w-3 h-3 rounded-full bg-purple-500" />
          <span class="text-gray-300">Queen (Leader)</span>
        </div>
        <div class="flex items-center gap-2">
          <div class="w-3 h-3 rounded-full bg-blue-500" />
          <span class="text-gray-300">Worker</span>
        </div>
        <div class="flex items-center gap-2">
          <div class="w-3 h-3 rounded-full bg-green-500" />
          <span class="text-gray-300">Coordinator</span>
        </div>
        <div class="flex items-center gap-2">
          <div class="w-3 h-3 rounded-full bg-gray-500" />
          <span class="text-gray-300">Peer</span>
        </div>
      </div>
      <div class="mt-2 pt-2 border-t border-gray-700 space-y-1">
        <div class="flex items-center gap-2">
          <div class="w-8 h-0.5 bg-green-400" />
          <span class="text-gray-400">Active connection</span>
        </div>
        <div class="flex items-center gap-2">
          <div class="w-8 h-0.5 bg-gray-500 border-b border-dashed" />
          <span class="text-gray-400">Inactive</span>
        </div>
      </div>
    </div>

    <!-- Controls -->
    <div class="absolute top-4 right-4 flex flex-col gap-2">
      <UButton
        size="xs"
        color="neutral"
        variant="soft"
        icon="i-heroicons-plus"
        @click="zoomIn"
      />
      <UButton
        size="xs"
        color="neutral"
        variant="soft"
        icon="i-heroicons-minus"
        @click="zoomOut"
      />
      <UButton
        size="xs"
        color="neutral"
        variant="soft"
        icon="i-heroicons-arrow-path"
        @click="resetZoom"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import type { TopologyNode, TopologyEdge } from '@mroute/core';

interface PositionedNode extends TopologyNode {
  x: number;
  y: number;
}

const props = defineProps<{
  nodes: TopologyNode[];
  edges: TopologyEdge[];
  selectedNode?: string | null;
}>();

const emit = defineEmits<{
  'select-node': [nodeId: string];
}>();

// SVG dimensions and zoom
const svgWidth = 800;
const svgHeight = 600;
const zoom = ref(1);

const viewBox = computed(() => {
  const w = svgWidth / zoom.value;
  const h = svgHeight / zoom.value;
  const x = (svgWidth - w) / 2;
  const y = (svgHeight - h) / 2;
  return `${x} ${y} ${w} ${h}`;
});

// Calculate node positions using simple force-directed layout
const positionedNodes = computed<PositionedNode[]>(() => {
  if (props.nodes.length === 0) return [];

  const centerX = svgWidth / 2;
  const centerY = svgHeight / 2;

  // Find queen/leader node
  const queenNode = props.nodes.find(n => n.role === 'queen');

  if (queenNode) {
    // Hierarchical layout with queen in center
    const positions = new Map<string, { x: number; y: number }>();

    // Place queen at center
    positions.set(queenNode.id, { x: centerX, y: centerY });

    // Place other nodes in a circle around the queen
    const otherNodes = props.nodes.filter(n => n.id !== queenNode.id);
    const radius = Math.min(svgWidth, svgHeight) * 0.35;
    const angleStep = (2 * Math.PI) / Math.max(otherNodes.length, 1);

    otherNodes.forEach((node, index) => {
      const angle = index * angleStep - Math.PI / 2;
      positions.set(node.id, {
        x: centerX + radius * Math.cos(angle),
        y: centerY + radius * Math.sin(angle),
      });
    });

    return props.nodes.map(node => ({
      ...node,
      x: positions.get(node.id)?.x ?? centerX,
      y: positions.get(node.id)?.y ?? centerY,
    }));
  } else {
    // Circle layout when no queen
    const radius = Math.min(svgWidth, svgHeight) * 0.35;
    const angleStep = (2 * Math.PI) / props.nodes.length;

    return props.nodes.map((node, index) => {
      const angle = index * angleStep - Math.PI / 2;
      return {
        ...node,
        x: centerX + radius * Math.cos(angle),
        y: centerY + radius * Math.sin(angle),
      };
    });
  }
});

// Helper functions for positioning
function getNodePosition(nodeId: string) {
  const node = positionedNodes.value.find(n => n.id === nodeId);
  return node ?? { x: svgWidth / 2, y: svgHeight / 2 };
}

function getNodeX(nodeId: string) {
  return getNodePosition(nodeId).x;
}

function getNodeY(nodeId: string) {
  return getNodePosition(nodeId).y;
}

// Visual styling functions
function getNodeRadius(node: PositionedNode): number {
  const baseRadius = 30;
  const workloadFactor = (node.metadata?.workload as number) ?? 0.5;
  return baseRadius + workloadFactor * 15;
}

function getNodeFill(node: PositionedNode): string {
  if (props.selectedNode === node.id) {
    return 'rgb(147, 51, 234)'; // purple-600
  }

  const roleColors: Record<string, string> = {
    queen: 'rgb(168, 85, 247)', // purple-500
    worker: 'rgb(59, 130, 246)', // blue-500
    coordinator: 'rgb(34, 197, 94)', // green-500
    peer: 'rgb(107, 114, 128)', // gray-500
  };

  return roleColors[node.role] ?? 'rgb(107, 114, 128)';
}

function getNodeStroke(node: PositionedNode): string {
  if (props.selectedNode === node.id) {
    return 'rgb(192, 132, 252)'; // purple-400
  }
  return 'rgb(75, 85, 99)'; // gray-600
}

function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    active: 'rgb(34, 197, 94)', // green-500
    inactive: 'rgb(156, 163, 175)', // gray-400
    syncing: 'rgb(234, 179, 8)', // yellow-500
    failed: 'rgb(239, 68, 68)', // red-500
  };
  return colors[status] ?? 'rgb(156, 163, 175)';
}

function getEdgeColor(edge: TopologyEdge): string {
  const fromNode = props.nodes.find(n => n.id === edge.from);
  const toNode = props.nodes.find(n => n.id === edge.to);

  if (fromNode?.status === 'active' && toNode?.status === 'active') {
    return 'rgb(74, 222, 128)'; // green-400
  }
  return 'rgb(107, 114, 128)'; // gray-500
}

function getEdgeWidth(edge: TopologyEdge): number {
  return Math.max(1, edge.weight * 3);
}

function getRoleIcon(role: string): string {
  const icons: Record<string, string> = {
    queen: 'Q',
    worker: 'W',
    coordinator: 'C',
    peer: 'P',
  };
  return icons[role] ?? '?';
}

function truncateId(id: string): string {
  if (id.length <= 12) return id;
  return id.slice(0, 6) + '...' + id.slice(-4);
}

// Zoom controls
function zoomIn() {
  zoom.value = Math.min(zoom.value * 1.2, 3);
}

function zoomOut() {
  zoom.value = Math.max(zoom.value / 1.2, 0.5);
}

function resetZoom() {
  zoom.value = 1;
}

const svgRef = ref<SVGSVGElement | null>(null);
</script>

<style scoped>
svg {
  user-select: none;
}

.nodes g:hover circle:first-child {
  filter: brightness(1.2);
}
</style>
