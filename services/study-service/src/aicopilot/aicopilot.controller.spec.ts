import { Test, TestingModule } from '@nestjs/testing';
import { AiCopilotController } from './aicopilot.controller.js';
import { AiCopilotService } from './aicopilot.service.js';

describe('AiCopilotController', () => {
  let controller: AiCopilotController;
  const aiCopilotService = {
    streamResponse: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AiCopilotController],
      providers: [{ provide: AiCopilotService, useValue: aiCopilotService }],
    }).compile();

    controller = module.get<AiCopilotController>(AiCopilotController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

});
