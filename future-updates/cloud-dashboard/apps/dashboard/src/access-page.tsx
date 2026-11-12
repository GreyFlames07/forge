import { ShieldCheck, LogIn, LogOut, UserPlus } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

// @forge:code
// id: render_access_preview
// name: Render Access Preview
// description: Present disabled local access controls and hosted authentication screen previews without claiming session enforcement.
// component: component:dashboard_workbench
// symbol: AccessPage
// @forge:end
export function AccessPage({ navigate }: { navigate: (page: string) => void }) {
  return <section aria-label="Workspace access" className="max-w-3xl space-y-6">
    <Alert><ShieldCheck /><AlertDescription>Authentication is disabled in local mode. No accounts, roles, or sessions are enforced by this dashboard.</AlertDescription></Alert>
    <Card>
      <CardHeader><CardTitle>Workspace access <Badge variant="secondary" className="ml-2">Local</Badge></CardTitle><CardDescription>Hosted access management will become available when an authentication service is connected.</CardDescription></CardHeader>
      <CardContent className="space-y-5">
        <dl className="grid grid-cols-[auto_1fr] gap-x-8 gap-y-3 text-sm">
          <dt className="text-muted-foreground">Sign-in provider</dt><dd>Not connected</dd>
          <dt className="text-muted-foreground">Members</dt><dd>No hosted accounts connected</dd>
          <dt className="text-muted-foreground">Session</dt><dd>Local workspace · no sign-in required</dd>
        </dl>
        <Button variant="outline" disabled><UserPlus />Invite member</Button>
      </CardContent>
    </Card>
    <Card>
      <CardHeader><CardTitle>Roles <Badge variant="outline" className="ml-2">Preview</Badge></CardTitle><CardDescription>Proposed hosted permissions. These roles are not assigned or enforced locally.</CardDescription></CardHeader>
      <CardContent><Table aria-label="Proposed hosted roles">
        <TableHeader><TableRow><TableHead>Role</TableHead><TableHead>Access</TableHead></TableRow></TableHeader>
        <TableBody>
          <TableRow><TableCell className="align-top font-medium">Viewer</TableCell><TableCell className="whitespace-normal text-muted-foreground">Read model records, documents, and verification evidence.</TableCell></TableRow>
          <TableRow><TableCell className="align-top font-medium">Contributor</TableCell><TableCell className="whitespace-normal text-muted-foreground">Viewer access plus permitted review and workflow actions.</TableCell></TableRow>
          <TableRow><TableCell className="align-top font-medium">Administrator</TableCell><TableCell className="whitespace-normal text-muted-foreground">Manage workspace membership and access policies.</TableCell></TableRow>
        </TableBody>
      </Table></CardContent>
    </Card>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => navigate("Sign in")}><LogIn />Preview sign in</Button>
      <Button variant="outline" onClick={() => navigate("Sign out")}><LogOut />Preview sign out</Button>
    </div>
  </section>;
}

/** Hosted authentication screen layouts; local builds never collect credentials. */
export function AuthPage({ signingOut, navigate }: { signingOut: boolean; navigate: (page: string) => void }) {
  return <main className="flex min-h-svh items-center justify-center bg-background p-6" aria-label={signingOut ? "Sign out" : "Sign in"}>
    <div className="w-full max-w-sm space-y-6">
      <div className="forge-wordmark text-center">Forge</div>
      <Card>
        <CardHeader>
          <CardTitle><h1 className="text-xl">{signingOut ? "Sign out of Forge" : "Sign in to Forge"}</h1></CardTitle>
          <CardDescription>{signingOut ? "End your hosted workspace session." : "Access your hosted workspace with your organization account."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <Alert><AlertDescription>{signingOut ? "Local mode has no authenticated session to end. Sign out is disabled." : "Sign in is disabled in local mode. Continue directly to your workspace."}</AlertDescription></Alert>
          <Button className="w-full" disabled>{signingOut ? <LogOut /> : <LogIn />}{signingOut ? "Sign out" : "Continue with your organization"}</Button>
          <Button variant="outline" className="w-full" onClick={() => navigate("Overview")}>Continue locally</Button>
          <Button variant="link" className="h-auto w-full p-0" onClick={() => navigate("Access controls")}>Back to access controls</Button>
        </CardContent>
      </Card>
    </div>
  </main>;
}
