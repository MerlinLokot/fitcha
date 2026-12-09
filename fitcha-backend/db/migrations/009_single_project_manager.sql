-- Projects created through the API originally wrote the first membership in the
-- same transaction. Where that membership cannot be identified, use the oldest manager.
CREATE TEMP TABLE project_manager_choices ON COMMIT DROP AS
WITH candidates AS (
  SELECT member.id, member.project_id, member.added_at,
    member.added_at = project.created_at AS joined_at_creation,
    count(*) FILTER (WHERE member.added_at = project.created_at)
      OVER (PARTITION BY member.project_id) AS creation_members,
    EXISTS (SELECT 1 FROM project_member_roles
      WHERE member_id = member.id AND role = 'MANAGER') AS is_manager
  FROM project_members member
  JOIN projects project ON project.id = member.project_id
)
SELECT DISTINCT ON (project_id) id
FROM candidates
WHERE (joined_at_creation AND creation_members = 1) OR is_manager
ORDER BY project_id, (joined_at_creation AND creation_members = 1) DESC, added_at, id;

-- Former managers with no remaining role are no longer project members.
DELETE FROM project_members member
WHERE member.id NOT IN (SELECT id FROM project_manager_choices)
  AND EXISTS (SELECT 1 FROM project_member_roles WHERE member_id = member.id AND role = 'MANAGER')
  AND NOT EXISTS (SELECT 1 FROM project_member_roles WHERE member_id = member.id AND role <> 'MANAGER');

DELETE FROM project_member_roles
WHERE role = 'MANAGER' AND member_id NOT IN (SELECT id FROM project_manager_choices);

INSERT INTO project_member_roles (member_id, role)
SELECT id, 'MANAGER' FROM project_manager_choices
ON CONFLICT DO NOTHING;
