import { useSelector } from 'react-redux'
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { useMe } from '../store'
import { Avatar, card } from '../ui'

export default function Team() {
  const me = useMe(); const team = useSelector((s) => s.team); const tasks = useSelector((s) => s.tasks)
  const open = (m) => tasks.filter((t) => t.assignee === m.id && t.col !== 'Done').length
  const data = team.map((m) => ({ name: m.name.split(' ')[0], Open: open(m), Done: tasks.filter((t) => t.assignee === m.id && t.col === 'Done').length }))
  return (
    <>
      <div className="mb-4"><h1 className="text-2xl font-bold">Team</h1><p className="text-sm text-slate-500">{team.length} members. Teammates join by registering on the sign-up page.</p></div>
      <div className="stagger grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-4">
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500"><th className="pb-2">Member</th><th>Role</th><th>Open tasks</th></tr></thead>
            <tbody>{team.map((m) => (
              <tr key={m.id} className="border-t border-slate-100 transition-colors hover:bg-indigo-50/40">
                <td className="py-2"><div className="flex items-center gap-2"><Avatar name={m.name} /><div><p className="font-medium">{m.name}{m.id === me.id && ' (you)'}</p><p className="text-xs text-slate-400">{m.email}</p></div></div></td>
                <td className="capitalize">{m.access}</td><td>{open(m)}</td></tr>))}</tbody>
          </table>
        </div>
        <div className={card}><h2 className="font-semibold text-sm mb-2">Workload</h2>
          <div className="h-56"><ResponsiveContainer><BarChart data={data}><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} width={24} tick={{ fontSize: 11 }} /><Tooltip /><Legend />
            <Bar dataKey="Open" stackId="a" fill="#6366f1" /><Bar dataKey="Done" stackId="a" fill="#34d399" /></BarChart></ResponsiveContainer></div></div>
      </div>
    </>
  )
}
