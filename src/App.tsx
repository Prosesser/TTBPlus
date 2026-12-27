import { undo, useToast, notify } from './lib/actions'
import { usePath } from './router'
import { Ctx, useAppValue } from './useApp'
import { Landing } from './components/Landing'
import { Builder } from './components/Builder'
import { Icon } from './components/Icons'

export function App() {
  const value = useAppValue()
  const path = usePath()
  const toast = useToast()
  return (
    <Ctx.Provider value={value}>
      {path.startsWith('/builder') ? <Builder /> : <Landing />}
      <div className="toast-area" role="status">
        {toast && (
          <div className="toast">
            <span>{toast.text}</span>
            {toast.undo && <button className="text-btn" onClick={undo}>Undo</button>}
            <button className="icon-btn" aria-label="Dismiss" onClick={() => notify(null)}><Icon name="x" size={14} /></button>
          </div>
        )}
      </div>
    </Ctx.Provider>
  )
}
