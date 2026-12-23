import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { BrowserRouter } from 'react-router-dom'
import { store } from './store'
import App from './App'
import ErrorBoundary from './ErrorBoundary'
import './index.css'
import './reportErrors'

createRoot(document.getElementById('root')).render(
  <Provider store={store}>
    <BrowserRouter>
      <ErrorBoundary scope="app">
        <App />
      </ErrorBoundary>
    </BrowserRouter>
  </Provider>
)
