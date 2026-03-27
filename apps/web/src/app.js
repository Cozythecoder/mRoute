const apiBaseInput = document.querySelector("#api-base");
const apiBaseLabel = document.querySelector("#api-base-label");
const loadRuntimeButton = document.querySelector("#load-runtime");
const loadProvidersButton = document.querySelector("#load-providers");
const loadCatalogModelsButton = document.querySelector("#load-catalog-models");
const loadModelsButton = document.querySelector("#load-models");
const pickModelButton = document.querySelector("#pick-model");
const loadScenariosButton = document.querySelector("#load-scenarios");
const sendChatButton = document.querySelector("#send-chat");
const runtimeOutput = document.querySelector("#runtime-output");
const modelsOutput = document.querySelector("#models-output");
const scenarioOutput = document.querySelector("#scenario-output");
const chatOutput = document.querySelector("#chat-output");
const providerFilterInput = document.querySelector("#provider-filter");
const routeModelInput = document.querySelector("#route-model");
const modalityInput = document.querySelector("#modality");
const toolsInput = document.querySelector("#tools");
const minContextInput = document.querySelector("#min-context");
const promptInput = document.querySelector("#prompt");

function currentApiBase() {
  return apiBaseInput.value.trim().replace(/\/+$/, "");
}

function currentCriteria() {
  const provider = providerFilterInput.value.trim();
  const model = routeModelInput.value.trim();

  return {
    ...(provider ? { provider } : {}),
    ...(model ? { model } : {}),
    modality: modalityInput.value,
    tools: Boolean(toolsInput.checked),
    minContext: Number(minContextInput.value || "0")
  };
}

async function fetchJson(path, options = {}) {
  let response;

  try {
    response = await fetch(`${currentApiBase()}${path}`, options);
  } catch (error) {
    throw new Error(`Could not reach mRoute API at ${currentApiBase()}: ${error instanceof Error ? error.message : String(error)}`);
  }

  const rawBody = await response.text();
  let payload = {};

  if (rawBody.trim().length > 0) {
    try {
      payload = JSON.parse(rawBody);
    } catch {
      payload = { raw: rawBody };
    }
  }

  if (!response.ok) {
    const errorMessage =
      (typeof payload === "object" && payload && "error" in payload && typeof payload.error === "string" && payload.error) ||
      `${response.status} ${response.statusText}${rawBody ? `: ${rawBody.slice(0, 240)}` : ""}`;
    throw new Error(errorMessage);
  }

  return payload;
}

function print(target, payload) {
  target.textContent = JSON.stringify(payload, null, 2);
}

apiBaseInput.addEventListener("input", () => {
  apiBaseLabel.textContent = currentApiBase();
});

loadRuntimeButton.addEventListener("click", async () => {
  runtimeOutput.textContent = "Loading runtime status...";

  try {
    const payload = await fetchJson("/runtime");
    print(runtimeOutput, payload);
  } catch (error) {
    print(runtimeOutput, { error: String(error) });
  }
});

loadProvidersButton.addEventListener("click", async () => {
  modelsOutput.textContent = "Loading executable providers...";

  try {
    const payload = await fetchJson("/providers?executableOnly=true");
    print(modelsOutput, payload);
  } catch (error) {
    print(modelsOutput, { error: String(error) });
  }
});

loadCatalogModelsButton.addEventListener("click", async () => {
  modelsOutput.textContent = "Loading executable catalog models...";

  try {
    const criteria = currentCriteria();
    const query = new URLSearchParams({
      executableOnly: "true",
      ...(criteria.provider ? { provider: criteria.provider } : {})
    });
    const payload = await fetchJson(`/models?${query.toString()}`);
    print(modelsOutput, payload);
  } catch (error) {
    print(modelsOutput, { error: String(error) });
  }
});

loadModelsButton.addEventListener("click", async () => {
  modelsOutput.textContent = "Loading free models...";

  try {
    const criteria = currentCriteria();
    const query = new URLSearchParams({
      ...(criteria.provider ? { provider: criteria.provider } : {})
    });
    const payload = await fetchJson(`/models/free${query.toString() ? `?${query.toString()}` : ""}`);
    print(modelsOutput, payload);
  } catch (error) {
    print(modelsOutput, { error: String(error) });
  }
});

pickModelButton.addEventListener("click", async () => {
  modelsOutput.textContent = "Picking best model...";

  try {
    const criteria = currentCriteria();
    const query = new URLSearchParams({
      modality: criteria.modality,
      tools: String(criteria.tools),
      minContext: String(criteria.minContext),
      ...(criteria.provider ? { provider: criteria.provider } : {})
    });
    const payload = await fetchJson(`/pick?${query.toString()}`);
    print(modelsOutput, payload);
  } catch (error) {
    print(modelsOutput, { error: String(error) });
  }
});

loadScenariosButton.addEventListener("click", async () => {
  scenarioOutput.textContent = "Loading scenarios...";

  try {
    const payload = await fetchJson("/scenarios");
    print(scenarioOutput, payload);
  } catch (error) {
    print(scenarioOutput, { error: String(error) });
  }
});

sendChatButton.addEventListener("click", async () => {
  chatOutput.textContent = "Sending chat...";

  try {
    const criteria = currentCriteria();
    const payload = await fetchJson("/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        ...criteria,
        messages: [
          {
            role: "user",
            content: promptInput.value
          }
        ]
      })
    });
    print(chatOutput, payload);
  } catch (error) {
    print(chatOutput, { error: String(error) });
  }
});
