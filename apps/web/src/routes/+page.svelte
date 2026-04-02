<script>
	import { onMount } from 'svelte';
	import Sidebar from './components/Sidebar.svelte';
	import ProviderCard from './components/ProviderCard.svelte';
	import AgentList from './components/AgentList.svelte';
	import Chat from './components/Chat.svelte';

	let providers = [];
	let models = [];
	let agents = [];
	let activeView = 'dashboard';

	onMount(async () => {
		// In production, fetch from API
		providers = [
			{ name: 'anthropic', available: true, models: 5 },
			{ name: 'openai', available: false, models: 8 },
			{ name: 'ollama', available: true, models: 12 }
		];
		agents = [
			{ type: 'architect', status: 'idle', tasks: 0 },
			{ type: 'coder', status: 'busy', tasks: 3 },
			{ type: 'reviewer', status: 'idle', tasks: 0 }
		];
	});
</script>

<div class="app">
	<Sidebar bind:activeView />

	<main class="main">
		{#if activeView === 'dashboard'}
			<header class="header">
				<h1>mRoute Dashboard</h1>
				<p class="subtitle">Multi-provider LLM routing with agent swarms</p>
			</header>

			<section class="grid">
				<div class="card providers">
					<h2>Providers</h2>
					<div class="provider-list">
						{#each providers as provider}
							<ProviderCard {provider} />
						{/each}
					</div>
				</div>

				<div class="card agents">
					<h2>Active Agents</h2>
					<AgentList {agents} />
				</div>

				<div class="card metrics">
					<h2>Usage Metrics</h2>
					<div class="metric-grid">
						<div class="metric">
							<span class="value">1.2M</span>
							<span class="label">Tokens Today</span>
						</div>
						<div class="metric">
							<span class="value">$0.45</span>
							<span class="label">Cost Today</span>
						</div>
						<div class="metric">
							<span class="value">99.9%</span>
							<span class="label">Uptime</span>
						</div>
					</div>
				</div>

				<div class="card recent">
					<h2>Recent Activity</h2>
					<ul class="activity-list">
						<li>architect agent completed design task</li>
						<li>coder agent generated 3 files</li>
						<li>Switched to openai due to rate limit</li>
					</ul>
				</div>
			</section>
		{:else if activeView === 'chat'}
			<Chat />
		{:else if activeView === 'agents'}
			<div class="full-page">
				<h1>Agent Swarm Control</h1>
				<AgentList {agents} detailed />
			</div>
		{:else if activeView === 'settings'}
			<div class="full-page">
				<h1>Settings</h1>
				<p>Configure providers and preferences</p>
			</div>
		{/if}
	</main>
</div>

<style>
	.app {
		display: flex;
		min-height: 100vh;
	}

	.main {
		flex: 1;
		padding: 2rem;
		margin-left: 250px;
	}

	.header {
		margin-bottom: 2rem;
	}

	h1 {
		font-size: 2rem;
		font-weight: 700;
		background: linear-gradient(135deg, #60a5fa 0%, #a78bfa 100%);
		-webkit-background-clip: text;
		-webkit-text-fill-color: transparent;
	}

	.subtitle {
		color: #94a3b8;
		margin-top: 0.5rem;
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));
		gap: 1.5rem;
	}

	.card {
		background: #1e293b;
		border-radius: 12px;
		padding: 1.5rem;
		border: 1px solid #334155;
	}

	.card h2 {
		font-size: 1.1rem;
		font-weight: 600;
		margin-bottom: 1rem;
		color: #f1f5f9;
	}

	.provider-list {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.metric-grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 1rem;
	}

	.metric {
		text-align: center;
		padding: 1rem;
		background: #0f172a;
		border-radius: 8px;
	}

	.metric .value {
		display: block;
		font-size: 1.5rem;
		font-weight: 700;
		color: #60a5fa;
	}

	.metric .label {
		display: block;
		font-size: 0.875rem;
		color: #94a3b8;
		margin-top: 0.25rem;
	}

	.activity-list {
		list-style: none;
	}

	.activity-list li {
		padding: 0.75rem 0;
		border-bottom: 1px solid #334155;
		color: #cbd5e1;
		font-size: 0.875rem;
	}

	.activity-list li:last-child {
		border-bottom: none;
	}

	.full-page {
		padding: 1rem 0;
	}

	.full-page h1 {
		margin-bottom: 1rem;
	}
</style>
