<template>
  <UModal v-model="isOpen" :prevent-close="isExecuting">
    <UCard>
      <!-- Header -->
      <template #header>
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="tool-icon" :class="getToolIconClass(tool.category)">
              <UIcon :name="getToolIcon(tool.category)" class="w-5 h-5" />
            </div>
            <div>
              <h3 class="font-semibold text-gray-900 dark:text-white">
                {{ tool.name }}
              </h3>
              <p class="text-sm text-gray-500">{{ tool.category }}</p>
            </div>
          </div>
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-heroicons-x-mark"
            @click="close"
            :disabled="isExecuting"
          />
        </div>
      </template>

      <!-- Description -->
      <p class="text-gray-600 dark:text-gray-300 mb-4">{{ tool.description }}</p>

      <!-- Warning for dangerous tools -->
      <UAlert
        v-if="tool.dangerous || tool.requiresApproval"
        color="warning"
        icon="i-heroicons-exclamation-triangle"
        title="This tool requires approval"
        description="This operation may modify files or execute commands. Please review carefully."
        class="mb-4"
      />

      <!-- Form -->
      <UForm :state="formState" @submit="handleSubmit">
        <div class="space-y-4">
          <div
            v-for="(fieldSchema, fieldName) in inputFields"
            :key="fieldName"
            class="form-field"
          >
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              {{ fieldName }}
              <span v-if="isRequired(fieldSchema)" class="text-red-500">*</span>
            </label>
            <p v-if="getFieldDescription(fieldName)" class="text-xs text-gray-500 mb-1">
              {{ getFieldDescription(fieldName) }}
            </p>

            <!-- String Input -->
            <!-- @ts-ignore -->
            <UInput
              v-if="getFieldType(fieldSchema) === 'string' && !isEnum(fieldSchema)"
              v-model="formState[fieldName]"
              :placeholder="getFieldPlaceholder(fieldSchema)"
              :required="isRequired(fieldSchema)"
            />

            <!-- Number Input -->
            <!-- @ts-ignore -->
            <UInput
              v-else-if="getFieldType(fieldSchema) === 'number'"
              v-model.number="formState[fieldName]"
              type="number"
              :placeholder="getFieldPlaceholder(fieldSchema)"
              :required="isRequired(fieldSchema)"
            />

            <!-- Boolean Input -->
            <!-- @ts-ignore -->
            <UToggle
              v-else-if="getFieldType(fieldSchema) === 'boolean'"
              v-model="formState[fieldName]"
            />

            <!-- Enum/Select Input -->
            <!-- @ts-ignore -->
            <USelect
              v-else-if="isEnum(fieldSchema)"
              v-model="formState[fieldName]"
              :options="getEnumOptions(fieldSchema)"
              :required="isRequired(fieldSchema)"
            />

            <!-- Array Input -->
            <div v-else-if="getFieldType(fieldSchema) === 'array'" class="array-input">
              <div
                v-for="(item, index) in (formState[fieldName] as unknown[] || [])"
                :key="index"
                class="flex items-center gap-2 mb-2"
              >
                <!-- @ts-expect-error -->
                <UInput
                  v-model="(formState[fieldName] as string[])[index]"
                  class="flex-1"
                />
                <UButton
                  color="error"
                  variant="ghost"
                  icon="i-heroicons-trash"
                  size="xs"
                  @click="removeArrayItem(fieldName, index)"
                />
              </div>
              <UButton
                color="neutral"
                variant="soft"
                size="sm"
                icon="i-heroicons-plus"
                @click="addArrayItem(fieldName)"
              >
                Add Item
              </UButton>
            </div>

            <!-- Object/Record Input -->
            <div v-else-if="getFieldType(fieldSchema) === 'object'" class="object-input">
              <div
                v-for="(key, index) in Object.keys(formState[fieldName] as Record<string, unknown> || {})"
                :key="index"
                class="flex items-center gap-2 mb-2"
              >
                <!-- @ts-ignore -->
                <UInput
                  :model-value="key"
                  placeholder="Key"
                  class="flex-1"
                  @update:model-value="(newKey: string) => updateObjectKey(fieldName, key, newKey)"
                />
                <!-- @ts-expect-error -->
                <UInput
                  v-model="(formState[fieldName] as Record<string, string>)[key]"
                  placeholder="Value"
                  class="flex-1"
                />
                <UButton
                  color="error"
                  variant="ghost"
                  icon="i-heroicons-trash"
                  size="xs"
                  @click="removeObjectKey(fieldName, key)"
                />
              </div>
              <UButton
                color="neutral"
                variant="soft"
                size="sm"
                icon="i-heroicons-plus"
                @click="addObjectKey(fieldName)"
              >
                Add Entry
              </UButton>
            </div>

            <!-- Default Textarea for Complex Types -->
            <!-- @ts-ignore -->
            <UTextarea
              v-else
              v-model="formState[fieldName]"
              :placeholder="getFieldPlaceholder(fieldSchema)"
              :required="isRequired(fieldSchema)"
              :rows="4"
            />
          </div>
        </div>

        <!-- Progress -->
        <ToolProgress
          v-if="isExecuting || executionResult"
          :progress="currentProgress"
          :result="executionResult"
          class="mt-4"
        />

        <!-- Footer -->
        <div class="flex items-center justify-end gap-2 mt-6">
          <UButton
            color="neutral"
            variant="soft"
            @click="close"
            :disabled="isExecuting"
          >
            Cancel
          </UButton>
          <UButton
            type="submit"
            color="primary"
            :loading="isExecuting"
            :disabled="!isFormValid"
          >
            Execute
          </UButton>
        </div>
      </UForm>

      <!-- Result -->
      <ToolResultRenderer
        v-if="executionResult && !isExecuting"
        :result="executionResult"
        class="mt-4"
      />
    </UCard>
  </UModal>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue';

// Inline type definitions to avoid module resolution issues
interface ToolProgress {
  stage: string;
  message: string;
  percent?: number;
}

interface ToolDefinition {
  name: string;
  description: string;
  category: string;
  inputSchema: unknown;
  requiresApproval: boolean;
  dangerous: boolean;
}

interface Props {
  tool: ToolDefinition;
  open: boolean;
}

interface Emits {
  (e: 'close'): void;
  (e: 'execute', toolName: string, input: unknown): Promise<unknown>;
}

const props = defineProps<Props>();
const emit = defineEmits<Emits>();

// State
const isOpen = ref(props.open);
const isExecuting = ref(false);
const formState = ref<Record<string, any>>({});
const executionResult = ref<unknown>(null);
const currentProgress = ref<ToolProgress | null>(null);
const inputFields = ref<Record<string, unknown>>({});
const fieldDescriptions = ref<Record<string, string>>({});

// Computed
const isFormValid = computed(() => {
  // Check required fields
  for (const [fieldName, fieldSchema] of Object.entries(inputFields.value)) {
    if (isRequired(fieldSchema)) {
      const value = formState.value[fieldName];
      if (value === undefined || value === null || value === '') {
        return false;
      }
    }
  }
  return true;
});

// Watchers
watch(() => props.open, (newValue) => {
  isOpen.value = newValue;
  if (newValue) {
    resetForm();
  }
});

watch(isOpen, (newValue) => {
  if (!newValue) {
    emit('close');
  }
});

// Initialize form from schema
onMounted(() => {
  resetForm();
});

function resetForm() {
  formState.value = {};
  executionResult.value = null;
  currentProgress.value = null;
  parseInputSchema();
}

function parseInputSchema() {
  const schema = props.tool.inputSchema as any;
  if (!schema || !schema._def) {
    inputFields.value = {};
    return;
  }

  const def = schema._def;

  if (def.typeName === 'ZodObject') {
    const shape = def.shape() || {};
    inputFields.value = shape;

    // Extract descriptions
    fieldDescriptions.value = {};
    for (const [key, value] of Object.entries(shape)) {
      const fieldDef = (value as any)._def;
      if (fieldDef?.description) {
        fieldDescriptions.value[key] = fieldDef.description;
      }

      // Set default values
      if (fieldDef?.typeName === 'ZodDefault') {
        formState.value[key] = fieldDef.defaultValue();
      } else if (fieldDef?.typeName === 'ZodArray') {
        formState.value[key] = [];
      } else if (fieldDef?.typeName === 'ZodBoolean') {
        formState.value[key] = false;
      } else if (fieldDef?.typeName === 'ZodRecord') {
        formState.value[key] = {};
      }
    }
  } else {
    inputFields.value = { value: schema };
  }
}

// Schema helpers
function getFieldType(fieldSchema: unknown): string {
  const def = (fieldSchema as any)?._def;
  if (!def) return 'string';

  switch (def.typeName) {
    case 'ZodString': return 'string';
    case 'ZodNumber': return 'number';
    case 'ZodBoolean': return 'boolean';
    case 'ZodArray': return 'array';
    case 'ZodObject': return 'object';
    case 'ZodRecord': return 'object';
    default: return 'string';
  }
}

function isRequired(fieldSchema: unknown): boolean {
  const def = (fieldSchema as any)?._def;
  if (!def) return true;
  return def.typeName !== 'ZodOptional' && def.typeName !== 'ZodDefault';
}

function isEnum(fieldSchema: unknown): boolean {
  const def = (fieldSchema as any)?._def;
  return def?.typeName === 'ZodEnum' || def?.typeName === 'ZodNativeEnum';
}

function getEnumOptions(fieldSchema: unknown): { label: string; value: string }[] {
  const def = (fieldSchema as any)?._def;
  if (!def?.values) return [];
  return def.values.map((v: string) => ({ label: v, value: v }));
}

function getFieldDescription(fieldName: string): string {
  return fieldDescriptions.value[fieldName] || '';
}

function getFieldPlaceholder(fieldSchema: unknown): string {
  const type = getFieldType(fieldSchema);
  switch (type) {
    case 'string': return 'Enter text...';
    case 'number': return 'Enter number...';
    case 'array': return 'Array values...';
    case 'object': return 'JSON object...';
    default: return '';
  }
}

// Array helpers
function addArrayItem(fieldName: string) {
  if (!formState.value[fieldName]) {
    formState.value[fieldName] = [];
  }
  (formState.value[fieldName] as unknown[]).push('');
}

function removeArrayItem(fieldName: string, index: number) {
  if (Array.isArray(formState.value[fieldName])) {
    (formState.value[fieldName] as unknown[]).splice(index, 1);
  }
}

// Object helpers
function addObjectKey(fieldName: string) {
  if (!formState.value[fieldName]) {
    formState.value[fieldName] = {};
  }
  (formState.value[fieldName] as Record<string, unknown>)['key'] = '';
}

function removeObjectKey(fieldName: string, key: string) {
  delete (formState.value[fieldName] as Record<string, unknown>)[key];
}

function updateObjectKey(fieldName: string, oldKey: string, newKey: string) {
  const obj = formState.value[fieldName] as Record<string, unknown>;
  obj[newKey] = obj[oldKey];
  delete obj[oldKey];
}

// Form submission
async function handleSubmit() {
  if (isExecuting.value) return;

  isExecuting.value = true;
  executionResult.value = null;
  currentProgress.value = {
    stage: 'starting',
    message: 'Starting execution...',
    percent: 0,
  };

  try {
    // Simulate progress updates
    const progressInterval = setInterval(() => {
      if (!isExecuting.value) {
        clearInterval(progressInterval);
        return;
      }
      currentProgress.value = {
        stage: 'running',
        message: 'Executing...',
        percent: Math.min((currentProgress.value?.percent || 0) + 10, 90),
      };
    }, 500);

    const result = await emit('execute', props.tool.name, formState.value);

    clearInterval(progressInterval);

    executionResult.value = result;
    currentProgress.value = {
      stage: 'complete',
      message: 'Execution completed',
      percent: 100,
    };
  } catch (error) {
    executionResult.value = {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
    currentProgress.value = {
      stage: 'error',
      message: 'Execution failed',
      percent: 100,
    };
  } finally {
    isExecuting.value = false;
  }
}

function close() {
  if (isExecuting.value) return;
  isOpen.value = false;
}

// Icon helpers
function getToolIcon(category: string): string {
  const icons: Record<string, string> = {
    file: 'i-heroicons-document-text',
    search: 'i-heroicons-magnifying-glass',
    web: 'i-heroicons-globe-alt',
    agent: 'i-heroicons-robot-face',
    task: 'i-heroicons-check-circle',
    memory: 'i-heroicons-brain',
    system: 'i-heroicons-cog-6-tooth',
  };
  return icons[category] || 'i-heroicons-wrench';
}

function getToolIconClass(category: string): string {
  const classes: Record<string, string> = {
    file: 'bg-blue-100 text-blue-600 dark:bg-blue-900 dark:text-blue-300',
    search: 'bg-green-100 text-green-600 dark:bg-green-900 dark:text-green-300',
    web: 'bg-purple-100 text-purple-600 dark:bg-purple-900 dark:text-purple-300',
    agent: 'bg-orange-100 text-orange-600 dark:bg-orange-900 dark:text-orange-300',
    task: 'bg-yellow-100 text-yellow-600 dark:bg-yellow-900 dark:text-yellow-300',
    memory: 'bg-pink-100 text-pink-600 dark:bg-pink-900 dark:text-pink-300',
    system: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300',
  };
  return classes[category] || 'bg-gray-100 text-gray-600';
}
</script>

<style scoped>
.tool-icon {
  @apply p-2 rounded-lg flex-shrink-0;
}

.form-field {
  @apply relative;
}

.array-input,
.object-input {
  @apply p-3 bg-gray-50 dark:bg-gray-800 rounded-lg;
}
</style>
