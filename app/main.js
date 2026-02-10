import OpenAI from "openai";
import fs from "fs";
import { execSync } from "child_process";

const tools = [
  {
    type: "function",
    function: {
      name: "read_file",
      description: "Read and return the contents of a file",
      parameters: {
        type: "object",
        required: ["file_path"],
        properties: {
          file_path: {
            type: "string",
            description: "The path to the file to read",
          },
        }
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_file",
      description: "Write content to a file",
      parameters: {
        type: "object",
        required: ["file_path", "content"],
        properties: {
          file_path: {
            type: "string",
            description: "The path of the file to write to"
          },
          content: {
            type: "string",
            description: "The content to write to the file"
          }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "Bash",
      description: "Execute a shell command",
      parameters: {
        type: "object",
        required: ["command"],
        properties: {
          command: {
            type: "string",
            description: "The command to execute"
          }
        }
      }
    }
  }
];

function handleToolCall(toolCall) {
  if (toolCall.type === "function" && toolCall.function?.name === "read_file") {
    const args = JSON.parse(toolCall.function.arguments);
    const filePath = args.file_path;
    if (filePath && fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, "utf8");
      return { role: "tool", tool_call_id: toolCall.id, content };
    }
    else {
      return { role: "tool", tool_call_id: toolCall.id, content: `File not found: ${filePath}` };
    }
  }
  else if (toolCall.type === "function" && toolCall.function?.name === "write_file") {
    const args = JSON.parse(toolCall.function.arguments);
    const filePath = args.file_path;
    const content = args.content;
    if (filePath && content !== undefined) {
      fs.writeFileSync(filePath, content, "utf8");
      return { role: "tool", tool_call_id: toolCall.id, content: `File written: ${filePath}` };
    }
    else {
      return { role: "tool", tool_call_id: toolCall.id, content: `Invalid arguments for write_file` };
    }
  }
  else if (toolCall.type === "function" && toolCall.function?.name === "Bash") {
    const args = JSON.parse(toolCall.function.arguments);
    const command = args.command;
    if (command) {
      try {
        const output = execSync(command, { encoding: "utf8", timeout: 30000 });
        return { role: "tool", tool_call_id: toolCall.id, content: output };
      }
      catch (error) {
        return { role: "tool", tool_call_id: toolCall.id, content: `Error executing command: ${error.message}` };
      }
    }
    else {
      return { role: "tool", tool_call_id: toolCall.id, content: `Invalid arguments for Bash` };
    }
  }
  return { role: "tool", tool_call_id: toolCall.id, content: "Unknown tool" };
}

async function main() {
  const [, , flag, prompt] = process.argv;
  const apiKey = process.env.OPENROUTER_API_KEY;
  const baseURL =
    process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }
  if (flag !== "-p" || !prompt) {
    throw new Error("error: -p flag is required");
  }

  const client = new OpenAI({ apiKey, baseURL });

  const messages = [
    { role: "user", content: prompt },
  ];

  console.error("Logs from your program will appear here!");

  const maxIterations = 10;
  for (let i = 0; i < maxIterations; i++) {
    const response = await client.chat.completions.create({
      model: "anthropic/claude-haiku-4.5",
      messages,
      tools,
    });

    if (!response.choices || response.choices.length === 0) {
      throw new Error("No choices in response");
    }

    const message = response.choices[0].message;
    messages.push(message);

    const toolCalls = message.tool_calls;
    if (toolCalls && toolCalls.length > 0) {
      for (const toolCall of toolCalls) {
        const toolMsg = handleToolCall(toolCall);
        console.error(`Tool ${toolCall.function.name}(${toolCall.function.arguments}) => ${toolMsg.content.substring(0, 100)}`);
        messages.push(toolMsg);
      }
    }
    else {
      // No tool calls — final text response
      console.log(message.content);
      break;
    }
  }
}

main();
