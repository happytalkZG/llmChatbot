/**
 * Tool 데이터를 Gemini에 전달하기 위한 포맷터
 */

/**
 * Tool을 Google Gemini Function Calling 형식으로 변환
 * @param {Object} tool - Tool 모델 인스턴스
 * @returns {Object} Gemini 함수 정의
 */
export function formatToolForGemini(tool) {
  const parameters = {
    type: 'object',
    properties: {},
    required: [],
  };

  // 파라미터 변환
  tool.parameters.forEach((param) => {
    const property = {
      type: param.type, // Gemini는 소문자 타입을 사용
      description: param.description,
    };

    if (param.type === 'object' && param.properties) {
      property.properties = {};
      param.properties.forEach((prop) => {
        property.properties[prop.name] = {
          type: prop.type,
          description: prop.description,
        };
      });
    }

    if (param.type === 'array' && param.items) {
      property.items = {
        type: param.items.type,
      };
    }

    // enum 값이 있는 경우 추가
    if (param.enum) {
      property.enum = param.enum;
    }

    parameters.properties[param.name] = property;

    if (param.required) {
      parameters.required.push(param.name);
    }
  });

  return {
    name: tool.name,
    description: tool.description,
    parameters: parameters,
  };
}

/**
 * Tool을 일반적인 JSON Schema 형식으로 변환
 * @param {Object} tool - Tool 모델 인스턴스
 * @returns {Object} JSON Schema
 */
export function formatToolAsJsonSchema(tool) {
  const schema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: tool.name,
    description: tool.description,
    type: 'object',
    properties: {},
    required: [],
  };

  // 파라미터 변환
  tool.parameters.forEach((param) => {
    const property = {
      type: param.type,
      description: param.description,
    };

    if (param.defaultValue !== undefined) {
      property.default = param.defaultValue;
    }

    if (param.type === 'object' && param.properties) {
      property.properties = {};
      param.properties.forEach((prop) => {
        property.properties[prop.name] = {
          type: prop.type,
          description: prop.description,
        };
      });
    }

    if (param.type === 'array' && param.items) {
      property.items = {
        type: param.items.type,
      };
      if (param.items.type === 'object' && param.items.properties) {
        property.items.properties = {};
        param.items.properties.forEach((prop) => {
          property.items.properties[prop.name] = {
            type: prop.type,
            description: prop.description,
          };
        });
      }
    }

    schema.properties[param.name] = property;

    if (param.required) {
      schema.required.push(param.name);
    }
  });

  return schema;
}

/**
 * Tool을 간단한 텍스트 설명으로 변환
 * @param {Object} tool - Tool 모델 인스턴스
 * @returns {string} 텍스트 설명
 */
export function formatToolAsText(tool) {
  let text = `Tool: ${tool.name}\n`;
  text += `Description: ${tool.description}\n`;
  text += `Category: ${tool.category}\n`;

  if (tool.parameters.length > 0) {
    text += '\nParameters:\n';
    tool.parameters.forEach((param) => {
      text += `  - ${param.name} (${param.type}${
        param.required ? ', required' : ''
      }): ${param.description}\n`;
      if (param.defaultValue !== undefined) {
        text += `    Default: ${JSON.stringify(param.defaultValue)}\n`;
      }
    });
  }

  if (tool.metadata.examples && tool.metadata.examples.length > 0) {
    text += '\nExamples:\n';
    tool.metadata.examples.forEach((example, index) => {
      text += `  Example ${index + 1}:\n`;
      text += `    Input: ${JSON.stringify(example.input)}\n`;
      text += `    Output: ${JSON.stringify(example.output)}\n`;
      if (example.description) {
        text += `    Description: ${example.description}\n`;
      }
    });
  }

  return text;
}

/**
 * 여러 Tool을 배치로 변환
 * @param {Array} tools - Tool 배열
 * @param {string} format - 변환 형식 ('gemini', 'jsonschema', 'text')
 * @returns {Array|string} 변환된 도구 목록
 */
export function formatToolsBatch(tools, format = 'gemini') {
  const formatters = {
    gemini: formatToolForGemini,
    jsonschema: formatToolAsJsonSchema,
    text: formatToolAsText,
  };

  const formatter = formatters[format];
  if (!formatter) {
    throw new Error(`Unsupported format: ${format}`);
  }

  if (format === 'text') {
    return tools.map(formatter).join('\n---\n\n');
  }

  return tools.map(formatter);
}

/**
 * Tool 실행 결과를 언어모델 응답 형식으로 변환
 * @param {Object} tool - Tool 모델 인스턴스
 * @param {Object} result - 실행 결과
 * @returns {Object} 포맷된 결과
 */
export function formatToolResult(tool, result) {
  return {
    tool: {
      name: tool.name,
      category: tool.category,
    },
    success: result.success,
    data: result.data,
    execution: {
      timestamp: result.execution?.timestamp || new Date(),
      responseTime: result.execution?.responseTime,
    },
  };
}
