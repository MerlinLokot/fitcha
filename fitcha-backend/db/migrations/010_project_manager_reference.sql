ALTER TABLE projects ADD COLUMN project_manager_id uuid REFERENCES project_members(id);

UPDATE projects project
SET project_manager_id = member.id
FROM project_members member
JOIN project_member_roles assignment ON assignment.member_id = member.id
WHERE member.project_id = project.id AND assignment.role = 'MANAGER';
