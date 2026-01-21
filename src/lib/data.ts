import type { Project } from './types';

export const projects: Project[] = [
  {
    id: 'daylight-redesign',
    name: 'Daylight App Redesign',
    description: 'A complete overhaul of the Daylight application to improve user experience and modernize the interface.',
    category: 'Software Development',
    team: [
      { id: '1', name: 'Alice', avatarUrl: 'https://picsum.photos/seed/avatar1/100/100' },
      { id: '2', name: 'Bob', avatarUrl: 'https://picsum.photos/seed/avatar2/100/100' },
      { id: '3', name: 'Charlie', avatarUrl: 'https://picsum.photos/seed/avatar3/100/100' },
      { id: '4', name: 'Diana', avatarUrl: 'https://picsum.photos/seed/avatar4/100/100' },
    ],
    tasks: [
      { id: 'task-1', name: 'User Research & Persona Development', status: 'Done', priority: 'High', dueDate: '2024-08-10', loggedHours: 40, estimatedHours: 40 },
      { id: 'task-2', name: 'Wireframing & Prototyping', status: 'Done', priority: 'High', dueDate: '2024-08-20', loggedHours: 48, estimatedHours: 50 },
      { id: 'task-3', name: 'UI/UX Design Mockups', status: 'In Progress', priority: 'High', dueDate: '2024-09-05', loggedHours: 35, estimatedHours: 60, notes: 'Working on the main dashboard components. Awaiting feedback on the color palette.' },
      { id: 'task-4', name: 'Component Library Setup', status: 'In Progress', priority: 'Medium', dueDate: '2024-09-10', loggedHours: 20, estimatedHours: 40 },
      { id: 'task-5', name: 'Frontend Development - Dashboard', status: 'To-do', priority: 'High', dueDate: '2024-09-25', loggedHours: 0, estimatedHours: 80 },
      { id: 'task-6', name: 'Backend API Integration', status: 'To-do', priority: 'Medium', dueDate: '2024-10-01', loggedHours: 0, estimatedHours: 50 },
      { id: 'task-7', name: 'User Authentication Flow', status: 'To-do', priority: 'High', dueDate: '2024-09-15', loggedHours: 0, estimatedHours: 24 },
      { id: 'task-8', name: 'Quality Assurance & Testing', status: 'To-do', priority: 'Medium', dueDate: '2024-10-10', loggedHours: 0, estimatedHours: 40 },
      { id: 'task-9', name: 'Deployment to Staging', status: 'To-do', priority: 'Low', dueDate: '2024-10-15', loggedHours: 0, estimatedHours: 16 },
      { id: 'task-10', name: 'Create marketing page', status: 'Done', priority: 'Low', dueDate: '2024-08-15', loggedHours: 15, estimatedHours: 15 },
    ],
  },
  {
    id: 'q4-marketing-campaign',
    name: 'Q4 Marketing Campaign',
    description: 'Planning and execution of the marketing campaign for the fourth quarter.',
    category: 'Marketing',
    team: [
      { id: '2', name: 'Bob', avatarUrl: 'https://picsum.photos/seed/avatar2/100/100' },
      { id: '4', name: 'Diana', avatarUrl: 'https://picsum.photos/seed/avatar4/100/100' },
    ],
    tasks: [],
  },
];
