<script setup lang="ts">
import { ref } from 'vue';
import SkillsPanel from '../components/skills/SkillsPanel.vue';
import SkillDialog from '../components/skills/SkillDialog.vue';
import SkillResult from '../components/skills/SkillResult.vue';

interface Skill {
  name: string;
  description: string;
  category: string;
  categoryDisplay: string;
  source: string;
  sourceDisplay: string;
  executionMode: string;
  hasArguments: boolean;
}

interface SkillExecutionResult {
  success: boolean;
  skillName: string;
  output?: string;
  error?: string;
  duration: number;
}

const selectedSkill = ref<string | null>(null);
const executionResult = ref<SkillExecutionResult | null>(null);

function handleExecute(skill: Skill) {
  selectedSkill.value = skill.name;
}

function handleExecuted(result: SkillExecutionResult) {
  executionResult.value = result;
}

function closeDialog() {
  selectedSkill.value = null;
}

function closeResult() {
  executionResult.value = null;
}

definePageMeta({
  layout: 'default'
});
</script>

<template>
  <div class="p-8">
    <div class="mb-6">
      <h1 class="text-2xl font-bold flex items-center gap-2">
        <UIcon name="i-heroicons-wrench-screwdriver" class="w-7 h-7 text-primary" />
        Skills
      </h1>
      <p class="text-gray-500 mt-1">
        Execute bundled, project, and custom skills
      </p>
    </div>

    <SkillsPanel @execute="handleExecute" />

    <SkillDialog
      :skill-name="selectedSkill"
      @close="closeDialog"
      @executed="handleExecuted"
    />

    <SkillResult
      :result="executionResult"
      @close="closeResult"
    />
  </div>
</template>
