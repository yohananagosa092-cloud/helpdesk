-- ראיה 1: משתמש, חשבון התחברות ו-session (בלי עמודות סודיות: אין password ואין token)
select u.email, u.role, a."providerId", (a."userId" = u.id) as account_linked,
       s.id as session_id, s."expiresAt", (s."expiresAt" > now()) as session_valid
from "User" u
join "Account" a on a."userId" = u.id
left join "Session" s on s."userId" = u.id
order by u.email, s."createdAt";

-- הטבלה Verification קיימת גם כשהיא ריקה
select count(*) as verification_rows from "Verification";

