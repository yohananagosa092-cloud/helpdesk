-- ראיה 4: טיוטה, פריט בתור השליחה והודעה יוצאת
select d.id as draft_id, d."ticketId", left(d.body, 40) as draft_start, d.version from "Draft" d;

select o.id as outbox_id, o.status, o.attempts, o."providerMessageId", o."sentAt",
       m.id as message_id, m.direction, m."externalMessageId",
       (select count(*) from "MockMailbox" mb where mb."outboxId" = o.id) as mock_results
from "Outbox" o join "Message" m on m.id = o."messageId"
order by o.id desc limit 5;
