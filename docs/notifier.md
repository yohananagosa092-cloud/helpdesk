# Notifier (Agent Notifications), סעיף 4

הכלי: [777genius/agent-notifications](https://github.com/777genius/agent-notifications). הוא מציג התראות בשולחן העבודה כש-Claude Code מסיים משימה, שואל שאלה או מחכה לאישור. זה כלי עזר בסביבת הפיתוח בלבד, לא חלק ממערכת הפניות.

## התקנה

התוסף נקרא ב-Claude Code בשם `claude-notifications-go` (גרסה 1.51.5). ההתקנה היא ברמת המשתמש, ולכן היא פעילה בכל הפרויקטים:

```powershell
claude plugin marketplace add 777genius/agent-notifications
claude plugin install claude-notifications-go@claude-notifications-go
claude plugin enable claude-notifications-go@claude-notifications-go
```

אחרי ההתקנה מפעילים מחדש את Claude Code, כי ה-hooks נטענים בתחילת שיחה. בפעם הראשונה מריצים בצ'אט `/claude-notifications-go:init`, שמוריד את קובץ ההרצה ל-Windows. להגדרות וצלילים: `/claude-notifications-go:settings`.

בדיקת מצב:

```powershell
claude plugin list          # צריך להופיע: Status: enabled
```

## אירועים נתמכים

| מצב ב-Claude Code | אירוע hook | כותרת ההתראה |
|---|---|---|
| סיום משימה | `Stop` | Completed |
| שאלה למשתמש | `PreToolUse` (`AskUserQuestion`) | Question |
| בקשת אישור להרצת כלי | `Notification` (`permission_prompt`) | Permission Request |
| תוכנית מוכנה | `PreToolUse` (`ExitPlanMode`) | Plan |

## תקלה שנמצאה ותוקנה (Windows)

בבדיקה ב-2026-12-05 התוסף היה כבוי, והכלי נכשל עם השגיאה:

```
ConfigPermissionDenied: path="C:\Users\yohan\AppData\Roaming\agent-notifications\config.json"
```

הפקודה `config inspect --json` הראתה את הסיבה: לתיקייה `C:\Users\yohan\AppData` יש הרשאת כתיבה לרכיב sandbox של אפליקציה אחרת (SID שמתחיל ב-`S-1-15-3-`). הכלי מסרב לקרוא הגדרות מנתיב שגורם זר יכול לשנות.

לפי התיעוד של הכלי (`docs/CONFIGURATION.md`) לא מסירים הרשאה כזו, כי היא שייכת לאפליקציה אחרת. במקום זה:

1. העברנו את תיקיית ההגדרות הישנה לגיבוי: `%APPDATA%\agent-notifications.bak-2026-12-05`. שום דבר לא נמחק.
2. הרצנו `claude-notifications-windows-amd64.exe config init`. הכלי יצר תיקיית הגדרות פרטית ב-`C:\ProgramData\agent-notifications-<SID של המשתמש>\`.
3. `config inspect --json` החזיר `"valid": true`.

## האירוע שיצר את ההתראה

שלחנו לכלי אירוע `PreToolUse` של `AskUserQuestion`, אותו אירוע ש-Claude Code שולח כשהסוכן שואל שאלה:

```powershell
$exe = "$env:USERPROFILE\.claude\plugins\cache\claude-notifications-go\claude-notifications-go\1.51.5\bin\claude-notifications-windows-amd64.exe"
'{"session_id":"solaris-notifier-test","hook_event_name":"PreToolUse","tool_name":"AskUserQuestion","tool_input":{"questions":[{"question":"Solaris helpdesk: Notifier test"}]},"cwd":"C:/Users/yohan/solaris-os"}' | & $exe handle-hook PreToolUse
```

התוצאה: התראת Windows בשם "Solaris helpdesk: Notifier test" עם צליל שאלה. מהיומן של הכלי:

```
[2026-12-05 20:18:46] Hook data: session=solaris-notifier-test, transcript=, tool=AskUserQuestion
[2026-12-05 20:18:46] Session name: bold solaris, git branch: main, folder: solaris-os
[2026-12-05 20:18:47] Desktop notification sent via Windows click-to-focus: title=❓ Solaris helpdesk: Notifier test
[2026-12-05 20:18:47] === Hook completed: PreToolUse ===
```

היומן המלא: [test-results/notifier-log.txt](test-results/notifier-log.txt).

## צילום מסך

ההתראה במרכז ההודעות של Windows (Win+N), 2026-12-05 בשעה 20:21. מתחת לכותרת מופיעים שם השיחה ותיקיית הפרויקט (`solaris-os`):

![התראת ה-Notifier במרכז ההודעות של Windows](notifier-screenshot.png)

הערה: אצלנו ההתראה לא קופצת על המסך אלא נכנסת ישר למרכז ההודעות. זה נקבע בהגדרות ההתראות של Windows.
