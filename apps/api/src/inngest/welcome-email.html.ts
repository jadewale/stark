// The welcome email body. Plain inline-styled HTML so it renders the same in every mail client.

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function welcomeEmailHtml({ firstName, appUrl }: { firstName: string; appUrl: string }) {
  const name = escape(firstName);
  const url = escape(appUrl);
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px;padding:32px;">
            <tr><td style="font-size:22px;font-weight:700;padding-bottom:16px;">Welcome to Stark, ${name}!</td></tr>
            <tr><td style="font-size:16px;line-height:24px;padding-bottom:24px;">Find a football game near you and book your spot in a few taps.</td></tr>
            <tr>
              <td>
                <a href="${url}" style="display:inline-block;background:#16a34a;color:#ffffff;text-decoration:none;font-weight:600;font-size:16px;padding:12px 24px;border-radius:8px;">Find a game</a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
