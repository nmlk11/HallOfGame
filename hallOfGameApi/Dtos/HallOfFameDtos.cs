namespace hallOfGameApi.Dtos;

public record HallOfFameSlotDto(
    int Rank,
    GameDto? Game);

public record AssignHallOfFameSlotDto(
    int? GameId);
