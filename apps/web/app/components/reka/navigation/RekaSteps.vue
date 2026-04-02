<script setup lang="ts">
// Stepper components don't exist in reka-ui, building with native HTML elements
import { computed } from 'vue'

export type StepStatus = 'pending' | 'in-progress' | 'completed' | 'error'

export interface Step {
  id: string
  title: string
  description?: string
  icon?: string
  status?: StepStatus
  disabled?: boolean
}

interface Props {
  steps: Step[]
  modelValue?: number
  orientation?: 'horizontal' | 'vertical'
  variant?: 'default' | 'simple' | 'dots'
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: 0,
  orientation: 'horizontal',
  variant: 'default'
})

const emit = defineEmits<{
  'update:modelValue': [step: number]
  change: [step: number, stepData: Step]
}>()

const currentStep = computed({
  get: () => props.modelValue,
  set: (value) => {
    emit('update:modelValue', value)
    emit('change', value, props.steps[value])
  }
})

const getStepStatus = (index: number): StepStatus => {
  const step = props.steps[index]
  if (step?.status) return step.status
  if (index < currentStep.value) return 'completed'
  if (index === currentStep.value) return 'in-progress'
  return 'pending'
}

const handleStepClick = (index: number) => {
  const step = props.steps[index]
  if (!step.disabled) {
    currentStep.value = index
  }
}

const getStepClasses = (index: number) => {
  const status = getStepStatus(index)
  return [
    'reka-steps__item',
    `reka-steps__item--${status}`,
    `reka-steps__item--${props.variant}`,
    { 'reka-steps__item--clickable': !props.steps[index]?.disabled }
  ]
}

const getIndicatorClasses = (index: number) => {
  const status = getStepStatus(index)
  return [
    'reka-steps__indicator',
    `reka-steps__indicator--${status}`,
    `reka-steps__indicator--${props.variant}`
  ]
}
</script>

<template>
  <div
    role="tablist"
    :aria-orientation="orientation"
    class="reka-steps"
    :class="[`reka-steps--${orientation}`, `reka-steps--${variant}`]"
  >
    <div
      v-for="(step, index) in steps"
      :key="step.id"
      role="tab"
      :aria-selected="index === currentStep"
      :aria-disabled="step.disabled"
      :class="getStepClasses(index)"
    >
      <button
        v-if="variant !== 'dots'"
        type="button"
        class="reka-steps__trigger"
        :disabled="step.disabled"
        @click="handleStepClick(index)"
      >
        <span :class="getIndicatorClasses(index)">
          <!-- Completed state -->
          <svg
            v-if="getStepStatus(index) === 'completed'"
            class="reka-steps__check"
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="none"
          >
            <path
              d="M2.5 7L5.5 10L11.5 4"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>

          <!-- Error state -->
          <svg
            v-else-if="getStepStatus(index) === 'error'"
            class="reka-steps__error"
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="none"
          >
            <path
              d="M3.5 3.5L10.5 10.5"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            />
            <path
              d="M10.5 3.5L3.5 10.5"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            />
          </svg>

          <!-- In progress or pending with icon -->
          <span
            v-else-if="step.icon"
            class="reka-steps__icon"
          >{{ step.icon }}</span>

          <!-- Step number -->
          <span
            v-else
            class="reka-steps__number"
          >{{ index + 1 }}</span>
        </span>

        <div class="reka-steps__content">
          <span class="reka-steps__title">
            {{ step.title }}
          </span>
          <span
            v-if="step.description && variant === 'default'"
            class="reka-steps__description"
          >
            {{ step.description }}
          </span>
        </div>
      </button>

      <!-- Dots variant -->
      <button
        v-else
        type="button"
        :class="getIndicatorClasses(index)"
        :disabled="step.disabled"
        @click="handleStepClick(index)"
      >
        <span class="reka-steps__dot" />
      </button>

      <!-- Separator between steps -->
      <div
        v-if="index < steps.length - 1"
        class="reka-steps__separator"
        :class="{
          'reka-steps__separator--completed': getStepStatus(index) === 'completed'
        }"
      />
    </div>
  </div>
</template>

<style scoped>
.reka-steps {
  display: flex;
  width: 100%;
}

.reka-steps--horizontal {
  flex-direction: row;
  align-items: flex-start;
  gap: 0;
}

.reka-steps--vertical {
  flex-direction: column;
  gap: 0;
}

.reka-steps__item {
  display: flex;
  flex: 1;
  position: relative;
}

.reka-steps--horizontal .reka-steps__item {
  flex-direction: row;
  align-items: flex-start;
  min-width: 0;
}

.reka-steps--vertical .reka-steps__item {
  flex-direction: column;
  align-items: flex-start;
}

.reka-steps__item--clickable {
  cursor: pointer;
}

.reka-steps__item--disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.reka-steps__trigger {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem;
  margin: -0.5rem;
  background: transparent;
  border: none;
  text-align: left;
  cursor: pointer;
  border-radius: 0.5rem;
  transition: all 0.2s ease-in-out;
}

.reka-steps__trigger:hover:not(:disabled) {
  background: var(--surface-tertiary);
}

.reka-steps__trigger:focus-visible {
  outline: 2px solid var(--accent-primary);
  outline-offset: 0;
}

.reka-steps__indicator {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 2rem;
  height: 2rem;
  border-radius: 9999px;
  font-size: 0.875rem;
  font-weight: 600;
  transition: all 0.2s ease-in-out;
}

.reka-steps__indicator--pending {
  background: var(--surface-tertiary);
  color: var(--text-secondary);
  border: 1px solid var(--border);
}

.reka-steps__indicator--in-progress {
  background: rgba(6, 182, 212, 0.1);
  color: var(--accent-primary);
  border: 2px solid var(--accent-primary);
  box-shadow: 0 0 8px rgba(6, 182, 212, 0.3);
}

.reka-steps__indicator--completed {
  background: var(--accent-primary);
  color: #0f172a;
  border: none;
}

.reka-steps__indicator--error {
  background: rgba(239, 68, 68, 0.1);
  color: var(--status-error);
  border: 2px solid var(--status-error);
}

.reka-steps__indicator--dots {
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 9999px;
  padding: 0;
  background: transparent;
  border: none;
}

.reka-steps__dot {
  display: block;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 9999px;
  background: var(--text-tertiary);
  transition: all 0.2s ease-in-out;
}

.reka-steps__item--in-progress .reka-steps__dot,
.reka-steps__indicator--in-progress .reka-steps__dot {
  background: var(--accent-primary);
  transform: scale(1.5);
}

.reka-steps__item--completed .reka-steps__dot,
.reka-steps__indicator--completed .reka-steps__dot {
  background: var(--accent-primary);
}

.reka-steps__item--error .reka-steps__dot,
.reka-steps__indicator--error .reka-steps__dot {
  background: var(--status-error);
}

.reka-steps__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 1rem;
  height: 1rem;
}

.reka-steps__check,
.reka-steps__error {
  width: 1rem;
  height: 1rem;
}

.reka-steps__content {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
}

.reka-steps__title {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
}

.reka-steps__item--pending .reka-steps__title {
  color: var(--text-secondary);
}

.reka-steps__item--in-progress .reka-steps__title {
  color: var(--accent-primary);
}

.reka-steps__description {
  font-size: 0.8125rem;
  color: var(--text-tertiary);
  margin: 0;
  line-height: 1.4;
}

.reka-steps__separator {
  flex: 1;
  background: var(--border);
  transition: all 0.2s ease-in-out;
}

.reka-steps--horizontal .reka-steps__separator {
  height: 2px;
  margin-top: 1rem;
  margin-left: 0.5rem;
  margin-right: 0.5rem;
  min-width: 1rem;
}

.reka-steps--vertical .reka-steps__separator {
  width: 2px;
  margin-left: 1rem;
  margin-top: 0.5rem;
  margin-bottom: 0.5rem;
  min-height: 1.5rem;
}

.reka-steps__separator--completed {
  background: var(--accent-primary);
}

/* Simple variant - minimal styling */
.reka-steps--simple .reka-steps__indicator {
  width: 1.5rem;
  height: 1.5rem;
  font-size: 0.75rem;
}

.reka-steps--simple .reka-steps__title {
  font-size: 0.8125rem;
}

.reka-steps--simple .reka-steps__description {
  display: none;
}

/* Dots variant */
.reka-steps--dots {
  justify-content: center;
  gap: 0.75rem;
}

.reka-steps--dots .reka-steps__item {
  flex: none;
}

.reka-steps--dots .reka-steps__separator {
  display: none;
}

.reka-steps--horizontal.reka-steps--dots .reka-steps__item {
  flex-direction: row;
  align-items: center;
}

.reka-steps--dots .reka-steps__indicator--dots {
  width: auto;
  height: auto;
  padding: 0.5rem;
}
</style>
