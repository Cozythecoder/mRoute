<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { useToast } from "#ui/composables/useToast";

const toast = useToast();

// Props and Emits
const props = defineProps<{
  modelValue: boolean;
  serverId: string;
  serverName: string;
  authType?: "oauth" | "apiKey" | "bearer" | "basic";
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  success: [];
  cancel: [];
}>();

// State
const step = ref<"select" | "oauth" | "apiKey" | "bearer" | "basic" | "success">(
  "select"
);
const loading = ref(false);
const oauthUrl = ref("");
const oauthState = ref("");

// Form data
const apiKey = ref("");
const bearerToken = ref("");
const username = ref("");
const password = ref("");

// API Base URL
const API_BASE = "/api/mcp";

// Computed
const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit("update:modelValue", value),
});

// Methods
async function startOAuth() {
  loading.value = true;
  try {
    const response = await fetch(
      `${API_BASE}/auth/${props.serverId}/initiate`,
      {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      }
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to initiate OAuth");
    }

    const data = await response.json();
    oauthUrl.value = data.authUrl;
    oauthState.value = data.state;

    // Open OAuth window
    const popup = window.open(
      oauthUrl.value,
      "mcp-oauth",
      "width=600,height=700,scrollbars=yes"
    );

    if (!popup) {
      throw new Error(
        "Popup blocked. Please allow popups for this site or copy the URL to authenticate manually."
      );
    }

    step.value = "oauth";

    // Listen for OAuth callback message
    const messageHandler = async (event: MessageEvent) => {
      if (event.data?.type === "mcp-oauth-callback") {
        window.removeEventListener("message", messageHandler);
        await handleOAuthCallback(event.data.code);
      }
    };

    window.addEventListener("message", messageHandler);
  } catch (error) {
    toast.add({
      title: "Error",
      description:
        error instanceof Error ? error.message : "Failed to start OAuth flow",
      color: "error",
    });
  } finally {
    loading.value = false;
  }
}

async function handleOAuthCallback(code: string) {
  loading.value = true;
  try {
    const response = await fetch(`${API_BASE}/auth/callback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        state: oauthState.value,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to complete OAuth");
    }

    const data = await response.json();

    // Store tokens
    if (data.tokens?.access_token) {
      await storeToken(data.tokens.access_token, data.tokens.refresh_token);
    }

    step.value = "success";
    toast.add({
      title: "Success",
      description: "Authentication completed successfully",
      color: "success",
    });

    emit("success");
  } catch (error) {
    toast.add({
      title: "Error",
      description:
        error instanceof Error ? error.message : "Failed to complete OAuth",
      color: "error",
    });
    step.value = "select";
  } finally {
    loading.value = false;
  }
}

async function submitApiKey() {
  if (!apiKey.value.trim()) {
    toast.add({
      title: "Error",
      description: "API key is required",
      color: "error",
    });
    return;
  }

  loading.value = true;
  try {
    const response = await fetch(
      `${API_BASE}/auth/${props.serverId}/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accessToken: apiKey.value,
        }),
      }
    );

    if (!response.ok) throw new Error("Failed to store API key");

    toast.add({
      title: "Success",
      description: "API key saved successfully",
      color: "success",
    });

    emit("success");
    close();
  } catch (error) {
    toast.add({
      title: "Error",
      description: "Failed to save API key",
      color: "error",
    });
  } finally {
    loading.value = false;
  }
}

async function submitBearerToken() {
  if (!bearerToken.value.trim()) {
    toast.add({
      title: "Error",
      description: "Bearer token is required",
      color: "error",
    });
    return;
  }

  loading.value = true;
  try {
    const response = await fetch(
      `${API_BASE}/auth/${props.serverId}/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accessToken: bearerToken.value,
        }),
      }
    );

    if (!response.ok) throw new Error("Failed to store token");

    toast.add({
      title: "Success",
      description: "Token saved successfully",
      color: "success",
    });

    emit("success");
    close();
  } catch (error) {
    toast.add({
      title: "Error",
      description: "Failed to save token",
      color: "error",
    });
  } finally {
    loading.value = false;
  }
}

async function submitBasicAuth() {
  if (!username.value.trim() || !password.value.trim()) {
    toast.add({
      title: "Error",
      description: "Username and password are required",
      color: "error",
    });
    return;
  }

  loading.value = true;
  try {
    // Encode credentials for Basic auth
    const credentials = btoa(`${username.value}:${password.value}`);

    const response = await fetch(
      `${API_BASE}/auth/${props.serverId}/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accessToken: credentials,
        }),
      }
    );

    if (!response.ok) throw new Error("Failed to store credentials");

    toast.add({
      title: "Success",
      description: "Credentials saved successfully",
      color: "success",
    });

    emit("success");
    close();
  } catch (error) {
    toast.add({
      title: "Error",
      description: "Failed to save credentials",
      color: "error",
    });
  } finally {
    loading.value = false;
  }
}

async function storeToken(accessToken: string, refreshToken?: string) {
  const response = await fetch(
    `${API_BASE}/auth/${props.serverId}/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        accessToken,
        refreshToken,
      }),
    }
  );

  if (!response.ok) throw new Error("Failed to store token");
}

function close() {
  emit("cancel");
  isOpen.value = false;
  reset();
}

function reset() {
  step.value = props.authType ? props.authType : "select";
  apiKey.value = "";
  bearerToken.value = "";
  username.value = "";
  password.value = "";
  oauthUrl.value = "";
  oauthState.value = "";
}

function copyUrl() {
  navigator.clipboard.writeText(oauthUrl.value);
  toast.add({ title: 'Copied', color: 'success' });
}

async function copyOauthUrl() {
  try {
    await navigator.clipboard.writeText(oauthUrl.value);
    toast.add({ title: "Copied", color: "success" });
  } catch {
    toast.add({ title: "Failed to copy", color: "error" });
  }
}

// Reset when dialog opens
watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      if (props.authType === "oauth") {
        step.value = "oauth";
        startOAuth();
      } else if (props.authType === "apiKey") {
        step.value = "apiKey";
      } else if (props.authType === "bearer") {
        step.value = "bearer";
      } else if (props.authType === "basic") {
        step.value = "basic";
      } else {
        step.value = "select";
      }
    }
  }
);
</script>

<template>
  <UModal v-model="isOpen" @close="close">
    <UCard>
      <template #header>
        <div class="flex items-center justify-between">
          <div>
            <h3 class="font-semibold">Authenticate MCP Server</h3>
            <p class="text-sm text-gray-500">{{ serverName }}</p>
          </div>
          <UButton
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            size="sm"
            @click="close"
          />
        </div>
      </template>

      <!-- Step: Select Auth Method -->
      <div v-if="step === 'select'" class="space-y-4">
        <p class="text-gray-600">Choose an authentication method:</p>

        <div class="grid grid-cols-1 gap-3">
          <UButton
            block
            color="primary"
            variant="outline"
            @click="step = 'oauth'; startOAuth()"
          >
            <UIcon name="i-lucide-key" class="w-4 h-4 mr-2" />
            OAuth 2.0
            <span class="ml-2 text-xs text-gray-500">Recommended</span>
          </UButton>

          <UButton
            block
            color="neutral"
            variant="outline"
            @click="step = 'apiKey'"
          >
            <UIcon name="i-lucide-lock" class="w-4 h-4 mr-2" />
            API Key
          </UButton>

          <UButton
            block
            color="neutral"
            variant="outline"
            @click="step = 'bearer'"
          >
            <UIcon name="i-lucide-shield" class="w-4 h-4 mr-2" />
            Bearer Token
          </UButton>

          <UButton
            block
            color="neutral"
            variant="outline"
            @click="step = 'basic'"
          >
            <UIcon name="i-lucide-user" class="w-4 h-4 mr-2" />
            Basic Auth
          </UButton>
        </div>
      </div>

      <!-- Step: OAuth Flow -->
      <div v-else-if="step === 'oauth'" class="text-center space-y-4">
        <div class="py-8">
          <ULoadingIcon size="xl" class="mx-auto mb-4" />
          <p class="text-gray-600">Waiting for authentication...</p>
          <p class="text-sm text-gray-500 mt-2">
            Please complete the authorization in the popup window.
          </p>
        </div>

        <div v-if="oauthUrl" class="text-sm">
          <p class="text-gray-500 mb-2">
            If the popup didn't open, copy this URL:
          </p>
          <div class="flex gap-2">
            <UInput
              :model-value="oauthUrl"
              readonly
              class="flex-1 text-xs"
            />
            <UButton
              color="neutral"
              size="sm"
              @click="copyOauthUrl"
            >
              Copy
            </UButton>
          </div>
        </div>

        <UButton color="neutral" block @click="step = 'select'">
          Cancel
        </UButton>
      </div>

      <!-- Step: API Key -->
      <div v-else-if="step === 'apiKey'" class="space-y-4">
        <UFormGroup label="API Key" required>
          <UInput
            v-model="apiKey"
            type="password"
            placeholder="Enter your API key"
            icon="i-lucide-lock"
          />
        </UFormGroup>

        <div class="flex gap-2">
          <UButton color="neutral" class="flex-1" @click="step = 'select'">
            Back
          </UButton>
          <UButton
            color="primary"
            class="flex-1"
            :loading="loading"
            @click="submitApiKey"
          >
            Save API Key
          </UButton>
        </div>
      </div>

      <!-- Step: Bearer Token -->
      <div v-else-if="step === 'bearer'" class="space-y-4">
        <UFormGroup label="Bearer Token" required>
          <UTextarea
            v-model="bearerToken"
            placeholder="Enter your bearer token"
            :rows="3"
          />
        </UFormGroup>

        <div class="flex gap-2">
          <UButton color="neutral" class="flex-1" @click="step = 'select'">
            Back
          </UButton>
          <UButton
            color="primary"
            class="flex-1"
            :loading="loading"
            @click="submitBearerToken"
          >
            Save Token
          </UButton>
        </div>
      </div>

      <!-- Step: Basic Auth -->
      <div v-else-if="step === 'basic'" class="space-y-4">
        <UFormGroup label="Username" required>
          <UInput v-model="username" placeholder="Enter username" />
        </UFormGroup>

        <UFormGroup label="Password" required>
          <UInput
            v-model="password"
            type="password"
            placeholder="Enter password"
          />
        </UFormGroup>

        <div class="flex gap-2">
          <UButton color="neutral" class="flex-1" @click="step = 'select'">
            Back
          </UButton>
          <UButton
            color="primary"
            class="flex-1"
            :loading="loading"
            @click="submitBasicAuth"
          >
            Save Credentials
          </UButton>
        </div>
      </div>

      <!-- Step: Success -->
      <div v-else-if="step === 'success'" class="text-center space-y-4">
        <UIcon
          name="i-lucide-check-circle"
          class="w-16 h-16 text-green-500 mx-auto"
        />
        <h4 class="font-semibold text-lg">Authentication Successful!</h4>
        <p class="text-gray-500">
          The MCP server is now authenticated and ready to use.
        </p>
        <UButton color="primary" block @click="close"> Done </UButton>
      </div>
    </UCard>
  </UModal>
</template>
