export class Role {
  id: string;
  /** Machine name, e.g. "warden". */
  name: string;
  label: string;
  description?: string;
  /** Permission strings; "*" = everything, "complaints:*" = every complaints permission. */
  permissions: string[];
  /** System roles cannot be deleted or renamed. */
  system: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}
