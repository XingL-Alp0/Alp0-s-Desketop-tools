const message = document.getElementById("message");
const items = document.getElementById("items");
const refresh = document.getElementById("refresh");

async function loadData() {
  message.textContent = "读取中…";
  items.replaceChildren();
  try {
    const response = await fetch("./data.json");
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    message.textContent = data.message;
    for (const item of data.items) {
      const listItem = document.createElement("li");
      listItem.textContent = item;
      items.appendChild(listItem);
    }
  } catch (error) {
    message.textContent = `读取失败：${error instanceof Error ? error.message : "未知错误"}`;
  }
}

refresh.addEventListener("click", () => {
  void loadData();
});
void loadData();
