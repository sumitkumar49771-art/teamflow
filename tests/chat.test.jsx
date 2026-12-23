// @vitest-environment jsdom
import { afterEach, beforeAll, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import Chat, { ChatBox, HelpChat } from '../src/pages/Chat'
import { api } from '../src/api'
import { login, store } from '../src/store'

const sent = []
beforeAll(() => {
  Element.prototype.scrollIntoView = () => {}
  // a fake server: no network is used
  api.defaults.adapter = async (config) => {
    const posting = config.method === 'post' && config.url === '/chat/messages'
    const body = posting ? JSON.parse(config.data) : null
    if (posting) sent.push(body)
    const message = (id, text) => ({ id, channel: 'team', text, sender: 'u2', senderName: 'Aman', createdAt: new Date().toISOString() })
    const data = posting ? { message: { ...message('m2', body.text), sender: 'u1', senderName: 'Me' } } : { messages: [message('m1', 'Hello from Aman')] }
    return { data, status: 200, statusText: 'OK', headers: {}, config }
  }
  store.dispatch({ type: login.fulfilled.type, payload: { id: 'u1', name: 'Me', access: 'member' } })
})
afterEach(cleanup)

const open = () =>
  render(
    <Provider store={store}>
      <MemoryRouter>
        <ChatBox channel="team" />
      </MemoryRouter>
    </Provider>
  )

test('chat shows messages from the server', async () => {
  open()
  expect(await screen.findByText('Hello from Aman')).toBeTruthy()
})

test('typing a message and pressing Send posts it and shows it', async () => {
  open()
  const box = screen.getByPlaceholderText('Type a message...')
  fireEvent.change(box, { target: { value: 'My reply' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]).toMatchObject({ channel: 'team', text: 'My reply' })
  expect(await screen.findByText('My reply')).toBeTruthy()
  expect(box.value).toBe('')
})

test('help chat still renders after moving to its own file', () => {
  render(
    <Provider store={store}>
      <MemoryRouter>
        <HelpChat />
      </MemoryRouter>
    </Provider>
  )
  expect(screen.getByPlaceholderText('Ask me anything...')).toBeTruthy()
})

test('the whole chat page renders after the split', () => {
  const view = render(
    <Provider store={store}>
      <MemoryRouter>
        <Chat />
      </MemoryRouter>
    </Provider>
  )
  expect(view.container.firstChild).toBeTruthy()
})
