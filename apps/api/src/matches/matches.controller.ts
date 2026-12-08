import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard, CurrentUser } from "../auth/auth";
import {
  DecisionDto,
  EditMatchDto,
  HistoryMatchesDto,
  JoinDto,
  ListMatchesDto,
  MatchDto,
  OpponentRequestDto,
  RatingDto,
  StatusDto,
} from "../domain/dto";
import { MatchesService } from "./matches.service";

@Controller("matches")
export class MatchesController {
  constructor(private readonly matches: MatchesService) {}
  @Get() list(@Query() query: ListMatchesDto) {
    return this.matches.list(query);
  }
  @Get("mine") @UseGuards(AuthGuard) mine(@CurrentUser() userId: string) {
    return this.matches.mine(userId);
  }
  @Get("history") @UseGuards(AuthGuard) history(
    @CurrentUser() userId: string,
    @Query() query: HistoryMatchesDto,
  ) {
    return this.matches.history(userId, query);
  }
  @Get(":id/contact") @UseGuards(AuthGuard) contact(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.matches.contact(id);
  }
  @Get(":id/ratings") @UseGuards(AuthGuard) ratings(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() userId: string,
  ) {
    return this.matches.ratings(id, userId);
  }
  @Post(":id/ratings") @UseGuards(AuthGuard) rate(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() userId: string,
    @Body() dto: RatingDto,
  ) {
    return this.matches.rate(id, userId, dto);
  }
  @Get(":id") detail(@Param("id", ParseUUIDPipe) id: string) {
    return this.matches.detail(id);
  }
  @Post() @UseGuards(AuthGuard) create(
    @CurrentUser() userId: string,
    @Body() dto: MatchDto,
  ) {
    return this.matches.create(userId, dto);
  }
  @Patch(":id") @UseGuards(AuthGuard) edit(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() userId: string,
    @Body() dto: EditMatchDto,
  ) {
    return this.matches.edit(id, userId, dto);
  }
  @Patch(":id/status") @UseGuards(AuthGuard) status(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() userId: string,
    @Body() dto: StatusDto,
  ) {
    return this.matches.status(id, userId, dto.status);
  }
  @Post(":id/requests") @UseGuards(AuthGuard) join(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() userId: string,
    @Body() dto: JoinDto,
  ) {
    return this.matches.join(id, userId, dto);
  }
  @Get(":id/requests/me") @UseGuards(AuthGuard) ownRequest(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() userId: string,
  ) {
    return this.matches.ownRequest(id, userId);
  }
  @Delete(":id/requests/me") @UseGuards(AuthGuard) withdraw(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() userId: string,
  ) {
    return this.matches.withdraw(id, userId);
  }
  @Get(":id/requests") @UseGuards(AuthGuard) requests(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() userId: string,
  ) {
    return this.matches.requests(id, userId);
  }
  @Patch(":id/requests/:requestId") @UseGuards(AuthGuard) decide(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @CurrentUser() userId: string,
    @Body() dto: DecisionDto,
  ) {
    return this.matches.decide(id, requestId, userId, dto.status);
  }
  @Post(":id/opponent-requests") @UseGuards(AuthGuard) requestOpponent(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() userId: string,
    @Body() dto: OpponentRequestDto,
  ) {
    return this.matches.requestOpponent(id, userId, dto);
  }
  @Get(":id/opponent-requests/me") @UseGuards(AuthGuard) ownOpponentRequest(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() userId: string,
  ) {
    return this.matches.ownOpponentRequest(id, userId);
  }
  @Delete(":id/opponent-requests/me") @UseGuards(AuthGuard) withdrawOpponent(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() userId: string,
  ) {
    return this.matches.withdrawOpponent(id, userId);
  }
  @Get(":id/opponent-requests") @UseGuards(AuthGuard) opponentRequests(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() userId: string,
  ) {
    return this.matches.opponentRequests(id, userId);
  }
  @Patch(":id/opponent-requests/:requestId") @UseGuards(AuthGuard)
  decideOpponent(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("requestId", ParseUUIDPipe) requestId: string,
    @CurrentUser() userId: string,
    @Body() dto: DecisionDto,
  ) {
    return this.matches.decideOpponent(id, requestId, userId, dto.status);
  }
}
