// What each role may do. This is the table shown on the Security page, so it is written to match the checks in the controllers
// (project/task/brain/workflow/user controllers and the authorize('admin') guards in routes/index.js). A test keeps the admin-only rows honest.
// level: 'full' = yes, 'own' = yes but only for their own work, 'none' = no
const roles = [
  { id: 'admin', name: 'Admin', summary: 'Full access to everything in the company', portal: 'Admin portal' },
  { id: 'member', name: 'Member', summary: 'Works on the projects they belong to', portal: 'User portal' },
]
const matrix = [
  { feature: 'Projects: see', admin: ['full', 'All projects'], member: ['own', 'Projects they own or belong to'] },
  { feature: 'Projects: create', admin: ['full', ''], member: ['full', 'They become the owner'] },
  { feature: 'Projects: edit or delete', admin: ['full', 'Any project'], member: ['own', 'Only projects they own'] },
  { feature: 'Tasks: create and see', admin: ['full', 'Any project'], member: ['own', 'Only projects they are on'] },
  { feature: 'Tasks: edit', admin: ['full', 'Any task'], member: ['own', 'Creator, assignee or project owner'] },
  { feature: 'Tasks: delete', admin: ['full', 'Any task'], member: ['own', 'Only tasks they created'] },
  { feature: 'Users: change roles, remove', admin: ['full', ''], member: ['none', ''] },
  { feature: 'Company analytics and AI team report', admin: ['full', ''], member: ['none', 'They see their own progress'] },
  { feature: 'Company Brain: read and add', admin: ['full', 'Everything'], member: ['own', 'Their projects; additions wait for approval'] },
  { feature: 'Company Brain: approve, delete approved', admin: ['full', ''], member: ['none', ''] },
  { feature: 'Automations: edit', admin: ['full', 'Any project'], member: ['own', 'Only projects they own'] },
  { feature: 'Chat: read all conversations', admin: ['full', ''], member: ['none', 'Only their own chats'] },
  { feature: 'Audit trail', admin: ['full', 'The whole system'], member: ['own', 'Their own activity, plus everything in projects they own'] },
  { feature: 'Login history, Security, System status', admin: ['full', ''], member: ['none', ''] },
]
module.exports = { roles, matrix }
