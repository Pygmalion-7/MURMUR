/**
 * 测试 OpenAI API Key 是否有效
 * 使用方法: node test-api-key.js
 */

import "dotenv/config";

const apiKey = process.env.OPENAI_API_KEY_LOCAL;

if (!apiKey) {
  console.error("❌ OPENAI_API_KEY_LOCAL 未配置");
  console.error("请在 server/.env 文件中设置: OPENAI_API_KEY_LOCAL=sk-...");
  process.exit(1);
}

console.log("========== API Key 验证 ==========");
console.log("API Key 前缀:", apiKey.slice(0, 20) + "...");
console.log("API Key 长度:", apiKey.length);
console.log("API Key 类型:", apiKey.startsWith("sk-proj-") ? "项目级 (sk-proj-*)" : "标准 (sk-*)");
console.log("");

// 测试通过简单的 API 调用验证 key
const testUrl = "https://api.openai.com/v1/models";
const cleanKey = apiKey.trim();

console.log("正在测试 API Key 有效性...");
console.log("测试 URL:", testUrl);

try {
  const response = await fetch(testUrl, {
    method: "GET",
    headers: {
      "Authorization": `Bearer ${cleanKey}`,
      "Content-Type": "application/json"
    }
  });

  console.log("HTTP 状态码:", response.status);
  
  if (response.status === 200) {
    console.log("✅ API Key 有效！可以访问 OpenAI API");
    const data = await response.json();
    console.log("可用模型数量:", data.data?.length || 0);
  } else if (response.status === 401) {
    console.error("❌ API Key 无效或已过期 (401 Unauthorized)");
    const errorText = await response.text();
    console.error("错误详情:", errorText);
  } else {
    console.warn("⚠️  意外的状态码:", response.status);
    const errorText = await response.text();
    console.log("响应内容:", errorText.substring(0, 200));
  }
} catch (error) {
  console.error("❌ 请求失败:", error.message);
}

console.log("==================================");

