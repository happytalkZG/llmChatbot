/**
 * Message formatter for Gemini
 * 
 * Converts messages between standard format and Gemini format
 * Standard format: { role: 'user'|'assistant'|'system', content: string, metadata?: object }
 */

/**
 * Convert messages to Gemini format
 * @param {Array} messages - Standard format messages
 * @returns {Array} Gemini format messages
 */
export function formatMessagesForGemini(messages) {
  return messages.map(msg => {
    // Gemini uses 'model' instead of 'assistant'
    const role = msg.role === 'assistant' ? 'model' : msg.role;
    
    return {
      role: role,
      parts: [{ text: msg.content }]
    };
  });
}

/**
 * Convert single message to Gemini format
 * @param {Object} message - Standard format message
 * @returns {Object} Gemini format message
 */
export function formatSingleMessage(message) {
  return {
    role: message.role === 'assistant' ? 'model' : message.role,
    parts: [{ text: message.content }]
  };
}

/**
 * Convert Gemini response to standard format
 * @param {Object} response - Gemini response
 * @returns {Object} Standard format message
 */
export function normalizeGeminiResponse(response) {
  const timestamp = new Date();
  
  // Handle both single response and array of candidates
  const content = response.candidates?.[0]?.content?.parts?.[0]?.text || 
                 response.parts?.[0]?.text || 
                 '';
  
  return {
    role: 'assistant',
    content: content,
    metadata: {
      model: response.model || 'gemini-pro',
      finishReason: response.candidates?.[0]?.finishReason,
      safetyRatings: response.candidates?.[0]?.safetyRatings
    },
    createdAt: timestamp
  };
}

/**
 * Extract system message from messages array
 * @param {Array} messages - Array of messages
 * @returns {Object} System message and remaining messages
 */
export function extractSystemMessage(messages) {
  const systemMessage = messages.find(msg => msg.role === 'system');
  const otherMessages = messages.filter(msg => msg.role !== 'system');
  
  return {
    system: systemMessage?.content || null,
    messages: otherMessages
  };
}

/**
 * Validate message format
 * @param {Object} message - Message to validate
 * @returns {boolean} Is valid
 */
export function isValidMessage(message) {
  return message &&
    typeof message === 'object' &&
    ['user', 'assistant', 'system'].includes(message.role) &&
    typeof message.content === 'string' &&
    message.content.length > 0;
}

/**
 * Validate messages array
 * @param {Array} messages - Messages to validate
 * @returns {Object} Validation result
 */
export function validateMessages(messages) {
  if (!Array.isArray(messages)) {
    return { valid: false, error: 'Messages must be an array' };
  }
  
  if (messages.length === 0) {
    return { valid: false, error: 'Messages array cannot be empty' };
  }
  
  for (let i = 0; i < messages.length; i++) {
    if (!isValidMessage(messages[i])) {
      return { 
        valid: false, 
        error: `Invalid message at index ${i}: must have role and content` 
      };
    }
  }
  
  // Check for alternating roles (some providers require this)
  let lastRole = null;
  for (let i = 0; i < messages.length; i++) {
    const currentRole = messages[i].role;
    if (currentRole !== 'system' && currentRole === lastRole) {
      return {
        valid: true,
        warning: `Consecutive ${currentRole} messages at index ${i}`
      };
    }
    if (currentRole !== 'system') {
      lastRole = currentRole;
    }
  }
  
  return { valid: true };
}


