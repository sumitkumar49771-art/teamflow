const test = require('node:test')
const assert = require('node:assert/strict')
const { langOf, faqAnswer } = require('../services/helpbot')

test('English stays English (even with the word "me"), Hinglish and Hindi are recognised', () => {
  for (const q of ['How do I add a task?', 'Tell me how to reset my password', 'Can you help me with my project?', 'What is a Python list?'])
    assert.equal(langOf(q), 'English', q)
  for (const q of ['Task kaise move karu?', 'Password kaise badlu?', 'Chat kahan jaati hai?', 'Python mein list kya hoti hai?'])
    assert.match(langOf(q), /^Hinglish/, q)
  assert.match(langOf('\u092a\u093e\u0938\u0935\u0930\u094d\u0921 \u0915\u0948\u0938\u0947 \u092c\u0926\u0932\u0942\u0902'), /^Hindi/)
})
test('the built-in fallback answers an English question in English', () => {
  assert.match(faqAnswer('Tell me what you can do'), /^I can't answer|^Hi|I can help/)
  assert.doesNotMatch(faqAnswer('Tell me what you can do'), /sawaal|nahi/)
})
