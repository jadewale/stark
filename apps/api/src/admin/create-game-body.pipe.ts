import { BadRequestException, Injectable, PipeTransform, ValidationPipe } from '@nestjs/common';
import { MAX_TEAMS_PER_GAME } from '@stark/shared';
import { VALIDATION_OPTIONS } from '../validation';
import { CreateGameDto, teamColorField, teamNameField } from './games.dto';

/**
 * Accepts CreateGameDto as JSON (`teams: [...]`) or as CreateGameForm (numbered team slots), and
 * validates both as CreateGameDto. Bound to a body typed as an interface, so the global pipe skips it.
 */
@Injectable()
export class CreateGameBodyPipe implements PipeTransform {
  private readonly validation = new ValidationPipe(VALIDATION_OPTIONS);

  async transform(body: unknown): Promise<CreateGameDto> {
    const plain = isRecord(body) && !('teams' in body) ? slotsToTeams(body) : body;
    return this.validation.transform(plain, { type: 'body', metatype: CreateGameDto });
  }
}

function slotsToTeams(body: Record<string, unknown>) {
  const rest = { ...body };
  const teams: { name: unknown; jerseyColor: unknown }[] = [];
  for (let n = 1; n <= MAX_TEAMS_PER_GAME; n++) {
    const name = take(rest, teamNameField(n));
    const jerseyColor = take(rest, teamColorField(n));
    if (name === undefined && jerseyColor === undefined) continue;
    if (name === undefined || jerseyColor === undefined) {
      throw new BadRequestException(`${teamNameField(n)} and ${teamColorField(n)} must be given together`);
    }
    teams.push({ name, jerseyColor });
  }
  return { ...rest, teams };
}

/** Removes `key` from `obj` and returns its value, treating a blank form field as absent. */
function take(obj: Record<string, unknown>, key: string): unknown {
  const value = obj[key];
  delete obj[key];
  return value === '' ? undefined : value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
