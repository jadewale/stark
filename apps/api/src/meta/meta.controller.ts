import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { JERSEY_COLOR_KEYS, JERSEY_COLORS, JerseyColor, type JerseyColorOption } from '@stark/shared';

class JerseyColorDto implements JerseyColorOption {
  @ApiProperty({ enum: JERSEY_COLOR_KEYS, enumName: 'JerseyColor', example: 'red' })
  key!: JerseyColor;
  @ApiProperty({ example: 'Red' }) label!: string;
  @ApiProperty({ example: '#C8102E', description: 'Swatch colour.' }) hex!: string;
}

const PALETTE: JerseyColorDto[] = JERSEY_COLOR_KEYS.map((key) => ({ key, ...JERSEY_COLORS[key] }));

/** Public lookup data for clients. */
@ApiTags('meta')
@Controller('meta')
export class MetaController {
  @Get('jersey-colors')
  @ApiOperation({ summary: 'The fixed jersey colour palette' })
  @ApiOkResponse({ type: [JerseyColorDto] })
  jerseyColors() {
    return PALETTE;
  }
}
