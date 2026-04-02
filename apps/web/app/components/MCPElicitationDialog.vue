<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { useToast } from "#ui/composables/useToast";

const toast = useToast();

// Types
interface ElicitationRequest {
  id: string;
  toolName: string;
  field: string;
  prompt: string;
  description?: string;
  type: "string" | "number" | "boolean" | "select" | "multiselect" | "file" | "secret";
  options?: Array<{ label: string; value: string }>;
  required?: boolean;
  default?: unknown;
  placeholder?: string;
}

// Props and Emits
const props = defineProps<{
  modelValue: boolean;
  request: ElicitationRequest | null;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  submit: [value: unknown];
  cancel: [];
}>();

// State
const value = ref<unknown>("");
const selectedFile = ref<File | null>(null);
const selectedOptions = ref<string[]>([]);

// Computed
const isOpen = computed({
  get: () => props.modelValue,
  set: (val) => emit("update:modelValue", val),
});

const title = computed(() => {
  if (!props.request) return "Input Required";
  return `Input Required: ${props.request.toolName}`;
});

const isSubmitDisabled = computed(() => {
  if (!props.request?.required) return false;

  switch (props.request.type) {
    case "boolean":
      return false; // Boolean always has a value
    case "select":
      return !value.value;
    case "multiselect":
      return selectedOptions.value.length === 0;
    case "file":
      return !selectedFile.value;
    default:
      return !value.value || (typeof value.value === "string" && !value.value.trim());
  }
});

// Methods
function submit() {
  let submitValue: unknown;

  switch (props.request?.type) {
    case "file":
      submitValue = selectedFile.value;
      break;
    case "multiselect":
      submitValue = selectedOptions.value;
      break;
    case "number":
      submitValue = Number(value.value);
      break;
    case "boolean":
      submitValue = Boolean(value.value);
      break;
    default:
      submitValue = value.value;
  }

  emit("submit", submitValue);
  reset();
}

function cancel() {
  emit("cancel");
  reset();
  isOpen.value = false;
}

function reset() {
  value.value = "";
  selectedFile.value = null;
  selectedOptions.value = [];
}

function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  if (input.files && input.files[0]) {
    selectedFile.value = input.files[0];
  }
}

function toggleOption(optionValue: string) {
  const index = selectedOptions.value.indexOf(optionValue);
  if (index === -1) {
    selectedOptions.value.push(optionValue);
  } else {
    selectedOptions.value.splice(index, 1);
  }
}

// Initialize with default value
watch(
  () => props.request,
  (req) => {
    if (req) {
      if (req.default !== undefined) {
        value.value = req.default;
      } else if (req.type === "boolean") {
        value.value = false;
      } else if (req.type === "multiselect") {
        selectedOptions.value = [];
      } else {
        value.value = "";
      }
    }
  },
  { immediate: true }
);
</script>

<template>
  <UModal v-model="isOpen" @close="cancel" :prevent-close="request?.required">
    <UCard>
      <template #header>
        <div class="flex items-center justify-between">
          <div>
            <h3 class="font-semibold">{{ title }}</h3>
            <p v-if="request?.description" class="text-sm text-gray-500">
              {{ request.description }}
            </p>
          </div>
          <UButton
            v-if="!request?.required"
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            size="sm"
            @click="cancel"
          />
        </div>
      </template>

      <div v-if="request" class="space-y-4">
        <!-- Prompt -->
        <div class="text-gray-700">
          <p class="font-medium">{{ request.field }}</p>
          <p class="text-sm text-gray-500">{{ request.prompt }}</p>
        </div>

        <!-- String Input -->
        <template v-if="request.type === 'string'">
          <UFormGroup :required="request.required">
            <UInput
              v-model="value as string"
              :placeholder="request.placeholder || `Enter ${request.field}`"
            />
          </UFormGroup>
        </template>

        <!-- Secret Input (Password) -->
        <template v-if="request.type === 'secret'">
          <UFormGroup :required="request.required">
            <UInput
              v-model="value as string"
              type="password"
              :placeholder="request.placeholder || `Enter ${request.field}`"
            />
          </UFormGroup>
        </template>

        <!-- Number Input -->
        <template v-if="request.type === 'number'">
          <UFormGroup :required="request.required">
            <UInput
              v-model.number="value as number"
              type="number"
              :placeholder="request.placeholder || `Enter ${request.field}`"
            />
          </UFormGroup>
        </template>

        <!-- Boolean Input -->
        <template v-if="request.type === 'boolean'">
          <UCheckbox
            v-model="value as boolean"
            :label="request.field"
          />
        </template>

        <!-- Select Input -->
        <template v-if="request.type === 'select' && request.options">
          <UFormGroup :required="request.required">
            <USelect
              v-model="value as string"
              :options="
                request.options.map((opt) => ({
                  label: opt.label,
                  value: opt.value,
                }))
              "
              :placeholder="`Select ${request.field}`"
            />
          </UFormGroup>
        </template>

        <!-- Multi-select Input -->
        <template v-if="request.type === 'multiselect' && request.options">
          <UFormGroup :required="request.required">
            <div class="space-y-2 max-h-48 overflow-y-auto">
              <label
                v-for="option in request.options"
                :key="option.value"
                class="flex items-center gap-2 p-2 hover:bg-gray-50 rounded cursor-pointer"
              >
                <UCheckbox
                  :model-value="selectedOptions.includes(option.value)"
                  @update:model-value="() => toggleOption(option.value)"
                />
                <span>{{ option.label }}</span>
              </label>
            </div>
          </UFormGroup>
        </template>

        <!-- File Input -->
        <template v-if="request.type === 'file'">
          <UFormGroup :required="request.required">
            <div class="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-primary transition-colors">
              <input
                type="file"
                @change="handleFileChange"
                class="hidden"
                id="elicit-file-input"
              />
              <label
                for="elicit-file-input"
                class="cursor-pointer block"
              >
                <UIcon name="i-lucide-upload" class="w-8 h-8 mx-auto mb-2 text-gray-400" />
                <p class="text-sm text-gray-600">
                  {{ selectedFile ? selectedFile.name : 'Click to select a file' }}
                </p>
                <p v-if="selectedFile" class="text-xs text-gray-500 mt-1">
                  {{ (selectedFile.size / 1024).toFixed(1) }} KB
                </p>
              </label>
            </div>
          </UFormGroup>
        </template>

        <!-- Required indicator -->
        <p v-if="request.required" class="text-xs text-gray-500">
          * This field is required
        </p>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton
            v-if="!request?.required"
            color="neutral"
            @click="cancel"
          >
            Cancel
          </UButton>
          <UButton
            color="primary"
            :disabled="isSubmitDisabled"
            @click="submit"
          >
            Submit
          </UButton>
        </div>
      </template>
    </UCard>
  </UModal>
</template>
