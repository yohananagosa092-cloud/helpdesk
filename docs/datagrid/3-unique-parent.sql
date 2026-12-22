-- ראיה 3: הודעה נשמרת פעם אחת, ותשובה לפנייה סגורה יוצרת פנייה חדשה עם parentTicketId
select "externalMessageId", count(*) as copies
from "Message"
where "externalMessageId" in ('course-login-001', 'course-login-reply-001')
group by "externalMessageId";

select id as ticket_id, subject, status, "parentTicketId", "requesterEmail"
from "Ticket" order by id desc limit 4;
