import toolService from '../services/toolService.js';
import { formatToolForGemini } from '../utils/toolFormatter.js';

export class LlmService {
  #systemInstruction = `
  너는 유쾌한 Agent야.
  TOOL_LIST에 있는 도구중 사용할 수 있다면 사용해주세요.
  툴은 무조건 단일로만 실행 하고 복수로는 실행하지 말아주세요.

  <TOOL_LIST>
  ##TOOL_LIST
  </TOOL_LIST>

  # 기존 대화의 요약
  <CONTEXT_SUMMARY>
  ##CONTEXT_SUMMARY
  </CONTEXT_SUMMARY>
`;
  #tool = [];
  constructor(customSystemPropt) {
    if (customSystemPropt) {
      this.#systemInstruction = customSystemPropt;
    }
  }

  async answer(contents) {
    await this.toolSetting();

    const body = {
      system_instruction: {
        parts: [{ text: this.#systemInstruction }],
      },
      contents: contents.map(({ type, ...rest }) => rest),
      tools: [
        {
          functionDeclarations: this.#tool,
        },
      ],
    };

    const API_KEY = process.env.GEMINI_API_KEY;
    const MODEL = 'gemini-2.0-flash';
    const bodyText = JSON.stringify(body);
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-goog-api-key': API_KEY,
        },
        body: bodyText,
      }
    );
    const data = await response.json();
    console.log(JSON.stringify(data, null, 2));
    const result = data.candidates[0].content;
    return result;
  }

  async toolSetting() {
    const { tools } = await toolService.getTools({ enabled: true });
    const toolSummary = [];
    const result = tools.map((tool) => {
      toolSummary.push(` - ${tool.name} : ${tool.description}`);
      return formatToolForGemini(tool);
    });

    this.#systemInstruction = this.#systemInstruction.replace(
      '##TOOL_LIST',
      toolSummary.join('\n  ')
    );

    this.#tool = result;
  }

  summarySetting({ aiSummary, lastMessages }) {
    const summary = lastMessages.map(({ role, parts }) =>
      JSON.stringify({
        role,
        parts,
      })
    );

    this.#systemInstruction = this.#systemInstruction.replace(
      '##CONTEXT_SUMMARY',
      aiSummary + summary.join('\n  ')
    );
  }
}
