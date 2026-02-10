import OpenAI from "openai";
import fs from "fs";

const client = new OpenAI({
    apiKey: apiKey,
    baseURL: baseURL,
  });


const tools = [
  {
    type: "function",
    function: {
    name: "Read",
    description: "Read and return the contents of a file",
    parameters: {
      type: "object",
      properties: {
        file_path: {
          type: "string",
          description: "The path to the file to read"
        }
      },
      required: ["file_path"]
     }
    },
  }
];

async function callLLM(messages) {

  const response = await client.chat.completions.create({
    model: "anthropic/claude-haiku-4.5",
    messages: messages,
    tools : tools
  });

  if (!response.choices || response.choices.length === 0) {
    throw new Error("no choices in response");
  }

  messages.push(response.choices[0].message);

  return response;
}

async function getToolResponse(response){
  const choice = response.choices[0];
  const toolCalls = choice.message?.tool_calls;
  let toolResponse = null;
  if (toolCalls && toolCalls.length > 0) {
    for (const tool_call of toolCalls) {
      if (tool_call.type === "function" && tool_call.function?.name === "Read") {
        const args = JSON.parse(tool_call.function.arguments);
        if (args?.file_path && fs.existsSync(args.file_path)) {
          toolResponse = fs.readFileSync(args.file_path, "utf8");
          console.log(toolResponse);
        } else {
          console.error(`File not found: ${args?.file_path}`);
        }
      }
    }
  }

  return {
    role: 'tool',
    toolCallId: toolCall.id,
    content: toolResponse,
  };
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

  
  const messages = [
    {
      role: "user",
      content: prompt
    }
  ];

  // You can use print statements as follows for debugging, they'll be visible when running tests.
  console.error("Logs from your program will appear here!");
  
  
  const maxIterations = 10;
  let iterationCount = 0;
  while (iterationCount < maxIterations) {
    iterationCount++;
    const response = await callLLM(messages);
    if (response.choices[0].message.toolCalls) 
    {
      messages.push(await getToolResponse(response));
    } 
    else 
    {
      break;
    }
    console.log(response.choices[0].message.content);
  }

  // TODO: Uncomment the lines below to pass the first stage
  
}

main();
