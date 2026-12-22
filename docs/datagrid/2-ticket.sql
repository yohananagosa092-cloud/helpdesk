-- ראיה 2: פנייה, הודעות ואירועים מקושרים. אחרי שינוי מצב: status, version ואירוע חדש
select t.id as ticket_id, t.status, t.version,
       (select count(*) from "Message" m where m."ticketId" = t.id) as messages,
       (select string_agg(e.action || ' (' || e."actorType" || ')', ', ' order by e.id) from "AuditEvent" e where e."ticketId" = t.id) as events,
       t.category, t."updatedAt"
from "Ticket" t
where t.id = (select "ticketId" from "Message" where "externalMessageId" = 'course-login-001');
