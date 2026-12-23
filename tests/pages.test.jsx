// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import NotFound from '../src/pages/NotFound'
import Auth from '../src/pages/Auth'
import { store } from '../src/store'

afterEach(cleanup)

const Where = () => <p data-testid="at">{useLocation().pathname}</p>
const open = (path, me) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <Routes>
        <Route path="*" element={path ? <Once me={me} from={path} /> : null} />
      </Routes>
    </MemoryRouter>
  )
// after a redirect, stop rendering NotFound so the test sees where it landed
function Once({ me, from }) {
  return useLocation().pathname === from ? <NotFound me={me} /> : null
}

const member = { access: 'member' }
const admin = { access: 'admin' }

test.each([
  ['/projects', null, '/login'],
  ['/admin/users', null, '/admin/login'],
  ['/login', member, '/'],
  ['/admin', member, '/'],
  ['/', admin, '/admin'],
  ['/admin/login', admin, '/admin'],
])('%s redirects correctly', (path, me, to) => {
  open(path, me)
  expect(screen.getByTestId('at').textContent).toBe(to)
})

test.each([null, member, admin])('unknown address shows Page not found (%o)', (me) => {
  open(me === admin ? '/admin/abc' : '/abc', me)
  expect(screen.getByText('Page not found')).toBeTruthy()
})

test('register stops when the two passwords differ', () => {
  render(
    <Provider store={store}>
      <MemoryRouter>
        <Auth portal="user" mode="register" />
      </MemoryRouter>
    </Provider>
  )
  const type = (selector, value) => fireEvent.change(document.querySelector(selector), { target: { value } })
  type('input[autocomplete="name"]', 'Test User')
  type('input[type="email"]', 'test@example.com')
  type('#au-pw', 'secret123')
  type('#au-cf', 'different1')
  fireEvent.submit(document.querySelector('form'))
  expect(screen.getByText('Passwords do not match')).toBeTruthy()
})
