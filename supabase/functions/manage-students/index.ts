import { serve } from "../_shared/serve.ts";
import { manageStudents } from "./handler.ts";

serve(manageStudents);
